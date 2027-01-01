import { useBridge, useData, usePanelState, usePublish, type PanelRef } from '@jaspers-ai/sdk'
import { useEffect, useRef, useState } from 'react'
import { gap, screen, type Order, type Pair } from './votes'
import './styles.css'

const size = 25
const number = new Intl.NumberFormat('en-US')
const rowId = (r: Pair) => JSON.stringify([r.companyId, r.personId, r.meeting, r.filing])
const pct = (v: number) => v.toFixed(2) + '%'

function Link({ url, children }: { url: string; children: string }) {
  const bridge = useBridge()
  const [failed, setFailed] = useState(false)
  return (
    <>
      <button
        className="link"
        onClick={() => {
          setFailed(false)
          void bridge.openLink(url).catch(() => setFailed(true))
        }}
      >
        {children}
      </button>
      {failed && <span role="alert">Could not open link</span>}
    </>
  )
}

function Evidence({ row }: { row: Pair }) {
  const same = row.filing === row.roleSource
  return (
    <section className="evidence" aria-label={row.ticker + ' vote counts'}>
      <div className="dates">
        <span>
          {row.company} · {row.meeting} meeting
        </span>
        {row.roleTicker !== row.ticker && <span>Roster ticker · {row.roleTicker}</span>}
      </div>
      <table>
        <thead>
          <tr>
            <th scope="col">Votes</th>
            <th scope="col">Pay</th>
            <th scope="col">Director</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">For</th>
            <td>{number.format(row.payFor)}</td>
            <td>{number.format(row.directorFor)}</td>
          </tr>
          <tr>
            <th scope="row">Against</th>
            <td>{row.payAgainst == null ? '—' : number.format(row.payAgainst)}</td>
            <td>{row.directorAgainst == null ? '—' : number.format(row.directorAgainst)}</td>
          </tr>
          {row.withheld != null && (
            <tr>
              <th scope="row">Withheld</th>
              <td>—</td>
              <td>{number.format(row.withheld)}</td>
            </tr>
          )}
          <tr>
            <th scope="row">Counted</th>
            <td>{number.format(row.payTotal)}</td>
            <td>{number.format(row.directorTotal)}</td>
          </tr>
        </tbody>
      </table>
      <div className="links">
        <Link url={row.filing}>{same ? 'Votes and role · SEC' : 'Votes · SEC'}</Link>
        {!same && (
          <Link url={row.roleSource}>{'Chair role · ' + new URL(row.roleSource).hostname.replace(/^www\./, '')}</Link>
        )}
      </div>
    </section>
  )
}

function Chart({ row: r }: { row: Pair }) {
  return (
    <span className="plot" aria-hidden="true">
      <span
        className="span"
        style={{ left: Math.min(r.paySupport, r.directorSupport) + '%', width: Math.abs(r.gapPp) + '%' }}
      />
      <span className="point pay" style={{ left: r.paySupport + '%' }} />
      <span className="point chair" style={{ left: r.directorSupport + '%' }} />
    </span>
  )
}

export function Oversight({ panel }: { panel: PanelRef }) {
  const { data, meta, error, loading, refetch } = useData('execscout/oversight', {})
  const [query, setQuery] = usePanelState(panel, 'query', '')
  const [order, setOrder] = usePanelState<Order>(panel, 'order', 'largest')
  const [page, setPage] = usePanelState(panel, 'page', 1)
  const [open, setOpen] = useState('')
  const viewport = useRef<HTMLElement>(null)
  const rows = screen((data ?? []) as Pair[], query, order)
  const pages = Math.max(1, Math.ceil(rows.length / size))
  const current = Math.min(page, pages)
  useEffect(() => {
    if (viewport.current) viewport.current.scrollTop = 0
  }, [current, query, order])
  const visible = rows.slice((current - 1) * size, current * size)
  const first = visible[0]
  const active = visible.find((row) => rowId(row) === open)
  const companies = new Set(rows.map((r) => r.companyId)).size
  const status = error ? 'error' : !data || loading ? 'loading' : 'ready'
  usePublish(panel, {
    status,
    companies,
    elections: rows.length,
    page: current,
    first: first ? { ticker: first.ticker, chair: first.chair, gapPp: first.gapPp } : null,
    expanded: active ? { ticker: active.ticker, chair: active.chair, meeting: active.meeting } : null,
  })
  if (error)
    return (
      <div className="oversight notice">
        <span role="alert">Vote comparison unavailable. {error}</span>
        <button onClick={refetch}>Retry</button>
      </div>
    )
  if (!data)
    return (
      <div className="oversight notice" role="status">
        Checking vote counts…
      </div>
    )
  function reset() {
    setOpen('')
    if (page !== 1) setPage(1)
  }
  return (
    <main className="oversight" ref={viewport} aria-label="Pay and compensation chair votes">
      <div className="toolbar">
        <input
          type="search"
          aria-label="Filter by ticker, company or chair"
          maxLength={80}
          placeholder="Ticker, company or chair"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            reset()
          }}
        />
        <select
          aria-label="Order votes"
          value={order}
          onChange={(e) => {
            setOrder(e.target.value as Order)
            reset()
          }}
        >
          <option value="largest">Largest gap</option>
          <option value="smallest">Smallest gap</option>
          <option value="pay">Lowest pay support</option>
          <option value="ticker">Ticker</option>
        </select>
        <button
          className="refresh"
          disabled={loading}
          onClick={refetch}
          aria-label="Refresh votes"
          title="Refresh votes"
        >
          <svg
            viewBox="0 0 16 16"
            width="15"
            height="15"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <path d="M14 2v5H9 M14 7a6 6 0 1 0-.3 3.2" />
          </svg>
        </button>
      </div>
      <div className="coverage">
        <span role="status">
          {loading
            ? 'Refreshing…'
            : String(meta.year) +
              ' · ' +
              rows.length +
              (rows.length === 1 ? ' election' : ' elections') +
              ' · ' +
              companies +
              (companies === 1 ? ' company' : ' companies')}
        </span>
        <span>
          {meta.payChecked === meta.electionsChecked
            ? 'Votes checked ' + String(meta.payChecked)
            : 'Pay checked ' + String(meta.payChecked) + ' · Elections checked ' + String(meta.electionsChecked)}
          {' · Chair roster ' + String(meta.asOf)}
        </span>
      </div>
      <div className="grid header" aria-hidden="true">
        <span>Company</span>
        <span>Compensation chair</span>
        <span className="axis">
          <span>0</span>
          <span>Support</span>
          <span>100%</span>
        </span>
        <span className="num">
          <i className="point pay" />
          Pay
        </span>
        <span className="num">
          <i className="point chair" />
          Director
        </span>
        <span className="num" title="Director support minus pay support">
          Dir − pay (pp)
        </span>
      </div>
      <ul>
        {visible.map((r) => {
          const id = rowId(r),
            expanded = open === id
          return (
            <li key={id}>
              <button
                className="grid row"
                aria-expanded={expanded}
                onClick={() => setOpen(expanded ? '' : id)}
                aria-description="Gap is director support minus pay support in percentage points. Toggle counts and sources."
              >
                <span className="company">
                  <span className="symbol">
                    <span aria-hidden="true">{expanded ? '−' : '+'}</span>
                    {r.ticker}
                  </span>
                  <span className="name">{r.company}</span>
                </span>
                <span className="who">{r.chair}</span>
                <Chart row={r} />
                <span className="num">
                  <i className="point pay" /> <b>Pay </b>
                  {pct(r.paySupport)}
                </span>
                <span className="num">
                  <i className="point chair" /> <b>Director </b>
                  {pct(r.directorSupport)}
                </span>
                <span className="num gap">
                  {gap(r.gapPp)}
                  <b> pp</b>
                </span>
              </button>
              {expanded && <Evidence row={r} />}
            </li>
          )
        })}
      </ul>
      {!visible.length && (
        <div className="notice">
          No matching elections.
          {query && (
            <button
              onClick={() => {
                setQuery('')
                reset()
              }}
            >
              Clear filter
            </button>
          )}
        </div>
      )}
      {pages > 1 && (
        <nav aria-label="Elections">
          <button
            disabled={current <= 1}
            onClick={() => {
              setPage(current - 1)
              setOpen('')
            }}
          >
            Previous
          </button>
          <span>
            {current} / {pages}
          </span>
          <button
            disabled={current >= pages}
            onClick={() => {
              setPage(current + 1)
              setOpen('')
            }}
          >
            Next
          </button>
        </nav>
      )}
      <footer>
        <span>Director − pay · percentage points</span>
        <span>
          {String(meta.matchedCompanies)} of {String(meta.payCompanies)} pay votes matched
        </span>
        <span>
          <Link url="https://execscout.org/data">ExecScout</Link> ·{' '}
          <Link url="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Link> · recalculated
        </span>
      </footer>
    </main>
  )
}
