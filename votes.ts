import { z } from 'zod'

export const host = 'openbb.execscout.org'
export const paths = ['pay-chairs.json', 'sp500/say-on-pay.json', 'sp500/director-votes.json'] as const
export const source =
  'ExecScout (CC BY 4.0), https://execscout.org/data. Support and gaps recalculated from vote counts.'
export const ticker = z.string().regex(/^[A-Z]{1,6}(-[A-Z])?$/)
const label = z.string().trim().min(1).max(160)
const percent = z.number().min(0).max(100)
const count = z.int().nonnegative()
const day = z.iso.date()
const filing = z.string().regex(/^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/\d+\/\d{18}\/[A-Za-z0-9_.-]+\.html?$/)
const roleLink = z
  .string()
  .max(500)
  .regex(/^https:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,}\/[A-Za-z0-9._~/-]+$/)
const meeting = z.object({ companyId: label, ticker, meeting: day, filing })
const vote = meeting.extend({ support: percent, for: count, against: count.nullable() })
const election = vote.extend({ directorId: label.nullish(), withheld: count.nullable() })
const envelope = z.object({
  schemaVersion: z.literal(1),
  year: z.int(),
  checked: day,
  membership: day,
  counts: z.record(z.string(), count),
})
const payFile = envelope.extend({ dataset: z.literal('sp500-say-on-pay'), records: z.array(vote).nonempty() })
const electionsFile = envelope.extend({
  dataset: z.literal('sp500-director-votes'),
  records: z.array(election).nonempty(),
})
const matchesFile = z.object({
  asOf: day,
  payChecked: day,
  electionsChecked: day,
  payCompanies: count,
  matchedCompanies: count,
  records: z
    .array(
      meeting.extend({
        company: label,
        chair: label,
        personId: label,
        roleTicker: ticker,
        roleSource: roleLink,
        asOf: day,
        paySupport: percent,
        directorSupport: percent,
      }),
    )
    .nonempty(),
})

type Meeting = z.infer<typeof meeting>
type Vote = z.infer<typeof vote> & { withheld?: number | null }
const key = (row: Meeting, id?: string) => JSON.stringify([row.companyId, row.ticker, row.meeting, row.filing, id])

function verify(condition: unknown): asserts condition {
  if (!condition) throw new Error('The vote counts and chair matches could not be reconciled. Refresh the data.')
}

function index<T extends Meeting>(rows: T[], id: (row: T) => string | undefined) {
  const byMeeting = new Map<string, T>()
  for (const row of rows) {
    const k = key(row, id(row))
    verify(!byMeeting.has(k))
    byMeeting.set(k, row)
  }
  return byMeeting
}

function support(row: Vote, published: number) {
  verify(row.against !== null || row.withheld != null)
  const denominator = row.for + (row.against ?? 0) + (row.withheld ?? 0)
  verify(Number.isSafeInteger(denominator) && denominator > 0)
  const value = (row.for / denominator) * 100
  // ExecScout publishes percentages to four decimal places. Round only for display.
  verify(row.support === published && Math.abs(value - published) <= 0.00005001)
  return { value, denominator }
}

export function compare(rawMatches: unknown, rawPay: unknown, rawElections: unknown, symbols: string[] = []) {
  const m = matchesFile.safeParse(rawMatches)
  const p = payFile.safeParse(rawPay)
  const e = electionsFile.safeParse(rawElections)
  if (!m.success || !p.success || !e.success) throw new Error('Unexpected ExecScout data. Check the feed version.')
  const matches = m.data,
    pay = p.data,
    elections = e.data
  verify(pay.year === elections.year && pay.membership === elections.membership)
  verify(matches.payChecked === pay.checked && matches.electionsChecked === elections.checked)
  verify(pay.records.length === pay.counts['say-on-pay'] && pay.records.length === matches.payCompanies)
  verify(elections.records.length === elections.counts['director-votes'])
  verify(new Set(matches.records.map((r) => r.companyId)).size === matches.matchedCompanies)
  const payments = index(pay.records, () => undefined)
  // Never infer a nominee from their name or treat an unlinked nominee as a match.
  const directors = index(
    elections.records.filter((r) => r.directorId),
    (r) => r.directorId ?? undefined,
  )
  const chairs = index(matches.records, (r) => r.personId)
  const all = Array.from(chairs.values(), (r) => {
    const a = payments.get(key(r)),
      b = directors.get(key(r, r.personId))
    verify(a && b && r.asOf === matches.asOf)
    const x = support(a, r.paySupport),
      y = support(b, r.directorSupport)
    return {
      ...r,
      paySupport: x.value,
      directorSupport: y.value,
      gapPp: y.value - x.value,
      payFor: a.for,
      payAgainst: a.against,
      payTotal: x.denominator,
      directorFor: b.for,
      directorAgainst: b.against,
      withheld: b.withheld,
      directorTotal: y.denominator,
    }
  })
  const rows = all.filter((r) => !symbols.length || symbols.includes(r.ticker))
  return {
    source,
    year: pay.year,
    membership: pay.membership,
    asOf: matches.asOf,
    payChecked: pay.checked,
    electionsChecked: elections.checked,
    matchedCompanies: matches.matchedCompanies,
    payCompanies: matches.payCompanies,
    unmatched: [...new Set(symbols)].filter((s) => !rows.some((r) => r.ticker === s)),
    rows: rows.sort((a, b) => b.gapPp - a.gapPp || a.ticker.localeCompare(b.ticker)),
  }
}

export type Pair = ReturnType<typeof compare>['rows'][number]
export const orders = ['largest', 'smallest', 'pay', 'ticker'] as const
export type Order = (typeof orders)[number]

export function screen(rows: Pair[], query: string, order: Order) {
  const term = query.trim().toLowerCase()
  const symbol = term.toUpperCase().replace('.', '-')
  const exact = rows.filter((r) => r.ticker === symbol)
  const view = exact.length
    ? exact
    : rows.filter(
        (r) =>
          !term ||
          r.ticker.toLowerCase().includes(term.replace('.', '-')) ||
          r.company.toLowerCase().includes(term) ||
          r.chair.toLowerCase().includes(term),
      )
  return view.sort((a, b) => {
    const diff =
      order === 'largest'
        ? b.gapPp - a.gapPp
        : order === 'smallest'
          ? a.gapPp - b.gapPp
          : order === 'pay'
            ? a.paySupport - b.paySupport
            : 0
    return diff || a.ticker.localeCompare(b.ticker) || a.chair.localeCompare(b.chair)
  })
}

export function gap(value: number) {
  const size = Math.abs(value).toFixed(2)
  return (size === '0.00' ? '' : value < 0 ? '−' : '+') + size
}
