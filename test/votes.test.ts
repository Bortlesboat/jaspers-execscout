import assert from 'node:assert/strict'
import test from 'node:test'
import { compare, gap, screen } from '../votes.ts'

function sample() {
  const meeting = {
    companyId: 'example',
    ticker: 'EX-A',
    meeting: '2026-01-02',
    filing: 'https://www.sec.gov/Archives/edgar/data/123/000000012326000001/file.htm',
  }
  const meta = { schemaVersion: 1, year: 2026, membership: '2026-03-01', checked: '2026-04-02' }
  const pay = {
    ...meta,
    dataset: 'sp500-say-on-pay',
    counts: { 'say-on-pay': 1 },
    records: [{ ...meeting, for: 4, against: 6, support: 40, abstain: 7 }],
  }
  const directors = {
    ...meta,
    dataset: 'sp500-director-votes',
    counts: { 'director-votes': 3 },
    records: [
      { ...meeting, directorId: 'sam', for: 2, against: null, withheld: 1, support: 66.6667, abstain: 6 },
      { ...meeting, directorId: 'lee', for: 1, against: 3, withheld: null, support: 25, abstain: 2 },
      { ...meeting, directorId: null, for: 0, against: 3, withheld: null, support: 0, abstain: 0 },
    ],
  }
  const chairs = {
    asOf: '2026-04-01',
    payChecked: meta.checked,
    electionsChecked: meta.checked,
    payCompanies: 1,
    matchedCompanies: 1,
    records: ['sam', 'lee'].map((id, i) => ({
      ...meeting,
      company: 'Company',
      chair: id === 'sam' ? 'Sam Example' : 'Lee Test',
      personId: id,
      asOf: '2026-04-01',
      roleSource: 'https://investor.example.org/chairs',
      roleTicker: 'EX-B',
      paySupport: 40,
      directorSupport: i === 0 ? 66.6667 : 25,
    })),
  }
  return { chairs, pay, directors }
}

test('co-chairs retain separate elections, role ticker and denominators', () => {
  const { chairs, pay, directors } = sample()
  const result = compare(chairs, pay, directors, ['EX-A', 'EX-A', 'OTHER'])
  assert.equal(result.matchedCompanies, 1)
  assert.deepEqual(result.unmatched, ['OTHER'])
  assert.equal(result.rows.length, 2)
  const [sam, lee] = result.rows
  assert.ok(sam && lee)
  assert.equal(sam.roleTicker, 'EX-B')
  assert.equal(sam.directorTotal, 3)
  assert.equal(sam.payTotal, 10)
  assert.equal(sam.withheld, 1)
  assert.equal(gap(sam.gapPp), '+26.67')
  assert.equal(gap(lee.gapPp), '−15.00')
  assert.equal(gap(-0.0001), '0.00')
  assert.equal(gap(0), '0.00')
  assert.equal(sam.asOf, '2026-04-01')
  assert.notEqual(sam.asOf, sam.meeting)
  assert.deepEqual(compare(chairs, pay, directors, ['EX']).rows, [])
})

test('calculate from counts before rounding, even when both published supports agree', () => {
  const { chairs, pay, directors } = sample()
  const row = directors.records[0]!
  row.for = 4895499
  row.withheld = 5104501
  row.support = 48.955
  chairs.records[0]!.directorSupport = 48.955
  const first = compare(chairs, pay, directors).rows[0]!
  assert.equal(gap(first.gapPp), '+8.95')
  assert.equal(first.directorTotal, 10000000)
})

test('exact ticker takes precedence over a substring and sorting preserves input', () => {
  const { chairs, pay, directors } = sample()
  const data = compare(chairs, pay, directors).rows
  data.push({ ...data[0]!, ticker: 'AAA', company: 'EX-A partners' })
  assert.deepEqual(
    screen(data, ' ex.a ', 'smallest').map((r) => r.personId),
    ['lee', 'sam'],
  )
  assert.equal(screen(data, 'LEE', 'pay').length, 1)
  assert.equal(screen(data, '', 'ticker')[0]!.ticker, 'AAA')
  assert.equal(screen(data, 'partners', 'pay')[0]!.company, 'EX-A partners')
  assert.equal(screen(data, 'unknown', 'largest').length, 0)
  assert.equal(data[0]!.personId, 'sam')
})

type Input = ReturnType<typeof sample>
const invalid: Record<string, (d: Input) => void> = {
  'different issuer': (d) => {
    d.pay.records[0]!.companyId = 'other'
  },
  'different share class': (d) => {
    d.directors.records[0]!.ticker = 'EX'
  },
  'same nominee on a different day': (d) => {
    d.directors.records[0]!.meeting = '2026-02-11'
  },
  'same meeting but different filing': (d) => {
    d.chairs.records[0]!.filing = d.chairs.records[0]!.filing.replace('file.htm', 'another.htm')
  },
  'missing person link': (d) => {
    d.directors.records[0]!.directorId = null
  },
  'ambiguous nominee': (d) => {
    d.directors.records[1]!.directorId = 'sam'
  },
  'duplicate pay vote': (d) => {
    d.pay.records.push(d.pay.records[0]!)
    d.pay.counts['say-on-pay'] = 2
    d.chairs.payCompanies = 2
  },
  'duplicate co-chair': (d) => {
    d.chairs.records[1] = d.chairs.records[0]!
  },
  'partial elections file': (d) => {
    d.directors.records.pop()
  },
  'version change': (d) => {
    d.pay.schemaVersion = 2
  },
  'out-of-sync feeds': (d) => {
    d.pay.checked = '2026-04-03'
  },
  'mismatched membership': (d) => {
    d.directors.membership = '2026-03-02'
  },
  'mismatched roster': (d) => {
    d.chairs.asOf = '2026-03-30'
  },
  'mismatched coverage': (d) => {
    d.chairs.matchedCompanies = 2
  },
  'malformed date': (d) => {
    d.chairs.asOf = '2026-02-29'
  },
  'fake SEC domain': (d) => {
    d.pay.records[0]!.filing = d.pay.records[0]!.filing.replace('.gov/', '.gov.example.org/')
  },
  'unsafe role link': (d) => {
    d.chairs.records[0]!.roleSource = 'javascript:alert(1)'
  },
  'zero denominator': (d) => {
    d.pay.records[0]!.for = 0
    d.pay.records[0]!.against = 0
  },
  'negative count': (d) => {
    d.directors.records[0]!.for = -1
  },
  'unsafe denominator': (d) => {
    d.directors.records[0]!.for = Number.MAX_SAFE_INTEGER
  },
  'missing voting basis': (d) => {
    d.directors.records[0]!.withheld = null
  },
  'wrong reported support': (d) => {
    d.directors.records[0]!.support = 60
  },
  'wrong vote totals': (d) => {
    d.pay.records[0]!.for = 5
  },
}
for (const [problem, change] of Object.entries(invalid))
  test('rejects ' + problem, () => {
    const values = sample()
    change(values)
    assert.throws(
      () => compare(values.chairs, values.pay, values.directors),
      /Unexpected ExecScout data|could not be reconciled/,
    )
  })
