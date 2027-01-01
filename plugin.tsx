import { definePlugin, defineSource, defineView } from '@jaspers-ai/sdk'
import { z } from 'zod'
import { Oversight } from './Oversight'
import { compare, host, paths, orders, ticker } from './votes'

const oversight = defineSource({
  description:
    'S&P 500 say-on-pay and compensation chair election support at the same meeting. Each row is one director, including co-chairs. gapPp = director minus pay in percentage points. asOf is the roster date. A missing match is inconclusive. Cite filing, roleSource and ExecScout (CC BY 4.0).',
  hosts: [host],
  ttlMs: 60 * 60 * 1000,
  input: z.object({
    symbols: z
      .array(ticker)
      .min(1)
      .max(50)
      .optional()
      .describe('Exact US tickers, e.g. WELL or BF-B. Omit for all matches.'),
  }),
  async run({ symbols }, ctx) {
    const data = await Promise.all(
      paths.map(async (path) => {
        const response = await ctx.fetch(`https://${host}/${path}`)
        if (!response.ok) throw new Error(`ExecScout returned HTTP ${response.status}. Try again later.`)
        return response.json()
      }),
    )
    return compare(data[0], data[1], data[2], symbols)
  },
})

export default definePlugin({
  id: 'execscout',
  sources: { oversight },
  views: {
    votes: defineView(Oversight, {
      title: 'Pay vs. compensation chair',
      state: z.object({
        query: z.string().max(80).default('').describe('Ticker, company or chair name.'),
        order: z.enum(orders).default('largest'),
        page: z.int().min(1).default(1),
      }),
      output: z.object({
        status: z.enum(['loading', 'ready', 'error']),
        companies: z.number(),
        elections: z.number(),
        page: z.number(),
        first: z.object({ ticker: z.string(), chair: z.string(), gapPp: z.number() }).nullable(),
        expanded: z.object({ ticker: z.string(), chair: z.string(), meeting: z.string() }).nullable(),
      }),
      instructions:
        'Compare shareholder votes for pay and for directors listed as compensation chairs on the roster date. Set query to a ticker, company or person, and reset page to 1. Orders are largest gap, smallest gap, lowest pay support and ticker. Positive means more support for the director. Open a row for denominators and both sources.',
      renders: [oversight],
      summarize: (_, out) =>
        out.status === 'ready'
          ? `${out.elections} elections at ${out.companies} companies${out.expanded ? ' · ' + out.expanded.ticker + ' · ' + out.expanded.chair : ''}`
          : out.status,
    }),
  },
})
