/**
 * A rate grid to read, not to edit. Next to the grid it replaces, each changed cell shows both.
 * On a phone every price is a line with its term: in columns the last ones were off the screen.
 */
import { currency, locale } from '@/shared/lib/market'
import { comparable } from '../lib/describe'
import type { RateGrid } from '../types'

const n = (v: number) => v.toLocaleString(locale())
const band = (bands: number[], i: number) => (i + 1 < bands.length ? `${n(bands[i]!)} – ${n(bands[i + 1]!)}` : `${n(bands[i]!)}+`)
const tierName = (t: string) => (t === 'ANY' ? 'Any tier' : `Tier ${t}`)

export function RateGridView({ grid, was, margin }: { grid: RateGrid; was?: RateGrid; margin: boolean }) {
  const old = comparable(grid, was)
  const show = (v: number | null | undefined) => (v == null ? 'No bid' : margin ? `${v < 0 ? '−' : '+'}${Math.abs(v)}` : `${v}%`)
  const dropped = Object.keys(was?.rates ?? {}).filter((t) => !(t in grid.rates))
  return (
    <div className="space-y-3">
      {Object.entries(grid.rates).map(([tier, rows]) => (
        <div key={tier} className="bg-white border border-ink/8 rounded-xl overflow-x-auto">
          <table className="block sm:table w-full text-[13px] tabular-nums">
            <caption className="block sm:table-caption text-left px-4 pt-2.5 pb-1 font-semibold text-ink">
              {tierName(tier)}{old && !old.rates[tier] && <span className="font-normal text-muted"> · new, not bid on until now</span>}
            </caption>
            <thead className="sr-only sm:not-sr-only sm:table-header-group">
              <tr className="text-muted border-b border-ink/6">
                <th scope="col" className="px-4 py-2 text-left font-medium">{currency()} \ months</th>
                {grid.term_bands.map((_, t) => <th key={t} scope="col" className="px-3 py-2 text-right font-medium whitespace-nowrap">{band(grid.term_bands, t)}</th>)}
              </tr>
            </thead>
            <tbody className="block sm:table-row-group">
              {rows.map((row, a) => (
                <tr key={a} className="block sm:table-row py-1.5 sm:py-0 border-b border-ink/6 last:border-0">
                  <th scope="row" className="block sm:table-cell px-4 py-1 sm:py-2 text-left font-normal text-muted whitespace-nowrap"><span className="sm:hidden">{currency()} </span>{band(grid.amount_bands, a)}</th>
                  {row.map((v, t) => {
                    const before = old?.rates[tier]?.[a]?.[t]
                    const changed = !!old?.rates[tier] && before !== v
                    return (
                      <td key={t} className={`flex justify-between sm:table-cell px-4 sm:px-3 py-1 sm:py-2 text-right whitespace-nowrap ${changed ? 'bg-amber-50 font-semibold text-ink' : v == null ? 'text-muted' : 'text-ink/80'}`}>
                        <span className="sm:hidden font-normal text-muted" aria-hidden>{band(grid.term_bands, t)} months</span>
                        <span>{changed && <><span className="sr-only">Now </span><s className="font-normal text-ink/60 decoration-ink/30">{show(before)}</s><span className="sr-only">, after approval</span>{' '}</>}
                        {show(v)}</span>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {dropped.length > 0 && <p className="text-[13px] font-semibold text-ink">No longer bid on: {dropped.map(tierName).join(', ')}</p>}
    </div>
  )
}
