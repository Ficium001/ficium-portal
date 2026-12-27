/**
 * RateGridEditor — a bank's rate card for one autobid rule.
 *
 * Rows: one table per client tier (A best), or a single "Any tier" table for
 * deposits and investments, where the tier is not used. Inside each table, one row per
 * amount band and one column per term band. Bands are lower bounds and always start at 0,
 * so every request falls in exactly one cell.
 *
 * An empty cell means "don't bid here". A tier switched off means "don't bid for that tier".
 * With a reference rate, every value is a margin over it (it may be negative).
 */
import { currency, locale } from '@/shared/lib/market'
import { Plus, X } from 'lucide-react'
import type { RateGrid } from '../types'

const ANY_TIER = 'ANY'
/** Compact inputs for a dense table (the shared form input is full width by design). */
const BOX = 'bg-white border border-ink/12 rounded-lg py-1.5 text-[13px] text-ink outline-hidden '
  + 'focus:border-ficium focus:ring-2 focus:ring-ficium/20 font-body placeholder:text-muted/60 disabled:bg-cream'
const MAX_BANDS = 8

export interface GridDraft {
  amountBands: string[]
  termBands:   string[]
  /** Tiers with a table, in A-D order; [ANY_TIER] alone for "any tier". */
  rowKeys:     string[]
  cells:       Record<string, string[][]>
}

const blankRows = (a: number, t: number) => Array.from({ length: a }, () => Array<string>(t).fill(''))

export function emptyGrid(tiers: string[]): GridDraft {
  return { amountBands: ['0'], termBands: ['0'], rowKeys: [...tiers],
           cells: Object.fromEntries(tiers.map((k) => [k, blankRows(1, 1)])) }
}

export function fromGrid(g: RateGrid): GridDraft {
  const keys = Object.keys(g.rates)
  return {
    amountBands: g.amount_bands.map(String),
    termBands:   g.term_bands.map(String),
    rowKeys:     keys,
    cells: Object.fromEntries(keys.map((k) => [k, (g.rates[k] ?? []).map((row) =>
      row.map((v) => (v == null ? '' : String(v))))])),
  }
}

/** The grid the API takes, or a sentence saying what to fix. */
export function toGrid(d: GridDraft, margin: boolean): RateGrid | string {
  const bands = (xs: string[], what: string, top: number): number[] | string => {
    const ns = xs.map((x) => Number(x.replace(/,/g, '')))
    if (ns.some((n, i) => !Number.isFinite(n) || xs[i]!.trim() === '')) return `Fill in every ${what} band.`
    if (ns[0] !== 0) return `The first ${what} band must start at 0.`
    if (ns.some((n, i) => i > 0 && n <= ns[i - 1]!)) return `${what[0]!.toUpperCase()}${what.slice(1)} bands must go up.`
    if (ns[ns.length - 1]! > top) return `${what[0]!.toUpperCase()}${what.slice(1)} bands stop at ${top.toLocaleString()}.`
    return ns
  }
  const a = bands(d.amountBands, 'amount', 1e12)
  if (typeof a === 'string') return a
  const t = bands(d.termBands, 'term', 480)
  if (typeof t === 'string') return t
  if (!d.rowKeys.length) return 'Switch on at least one tier.'
  const rates: RateGrid['rates'] = {}
  let priced = 0
  for (const k of d.rowKeys) {
    const rows = d.cells[k] ?? []
    rates[k] = rows.map((row) => row.map((x) => {
      if (x.trim() === '') return null
      priced += 1
      return Number(x)
    }))
    for (const v of rates[k]!.flat()) {
      if (v == null) continue
      const ok = margin ? Number.isFinite(v) && v >= -50 && v <= 50 : Number.isFinite(v) && v > 0 && v <= 100
      if (!ok) return margin
        ? `Tier ${k}: every margin must be from −50 to +50 percentage points.`
        : `Tier ${k}: every rate must be above 0 and at most 100%.`
    }
  }
  if (!priced) return 'The grid has no rate in any cell, so it would never bid.'
  return { amount_bands: a, term_bands: t, rates }
}

const fmtBand = (bands: string[], i: number, unit: string) => {
  const lo = Number(bands[i] || 0).toLocaleString(locale())
  return i + 1 < bands.length
    ? `${lo} – ${Number(bands[i + 1] || 0).toLocaleString(locale())} ${unit}`
    : `${lo}+ ${unit}`
}

export function RateGridEditor({
  value, onChange, tiers, names = {}, margin,
}: {
  value: GridDraft
  onChange: (d: GridDraft) => void
  tiers: string[]
  /** The bank's own names for its tiers. */
  names?: Record<string, string>
  /** Values are margins over a reference rate. */
  margin: boolean
}) {
  const d = value
  const anyMode = d.rowKeys.length === 1 && d.rowKeys[0] === ANY_TIER
  const set = (patch: Partial<GridDraft>) => onChange({ ...d, ...patch })

  const addBand = (which: 'amount' | 'term') => {
    if (which === 'amount') {
      if (d.amountBands.length >= MAX_BANDS) return
      const last = Number(d.amountBands[d.amountBands.length - 1] || 0)
      set({ amountBands: [...d.amountBands, String(last ? last * 2 : 500000)],
            cells: Object.fromEntries(Object.entries(d.cells).map(([k, rows]) =>
              [k, [...rows, [...(rows[rows.length - 1] ?? Array(d.termBands.length).fill(''))]]])) })
    } else {
      if (d.termBands.length >= MAX_BANDS) return
      const last = Number(d.termBands[d.termBands.length - 1] || 0)
      set({ termBands: [...d.termBands, String(Math.min(480, last ? last + 24 : 36))],
            cells: Object.fromEntries(Object.entries(d.cells).map(([k, rows]) =>
              [k, rows.map((r) => [...r, r[r.length - 1] ?? ''])])) })
    }
  }
  const removeBand = (which: 'amount' | 'term', i: number) => {
    if (which === 'amount') {
      set({ amountBands: d.amountBands.filter((_, j) => j !== i),
            cells: Object.fromEntries(Object.entries(d.cells).map(([k, rows]) => [k, rows.filter((_, j) => j !== i)])) })
    } else {
      set({ termBands: d.termBands.filter((_, j) => j !== i),
            cells: Object.fromEntries(Object.entries(d.cells).map(([k, rows]) =>
              [k, rows.map((r) => r.filter((_, j) => j !== i))])) })
    }
  }
  const setBand = (which: 'amount' | 'term', i: number, v: string) =>
    set(which === 'amount'
      ? { amountBands: d.amountBands.map((x, j) => (j === i ? v : x)) }
      : { termBands: d.termBands.map((x, j) => (j === i ? v : x)) })
  const setCell = (k: string, ai: number, ti: number, v: string) =>
    set({ cells: { ...d.cells, [k]: (d.cells[k] ?? []).map((row, a) =>
      a === ai ? row.map((x, t) => (t === ti ? v : x)) : row) } })

  const shape = () => blankRows(d.amountBands.length, d.termBands.length)
  const toggleTier = (t: string) => {
    if (d.rowKeys.includes(t)) {
      const rest = { ...d.cells }
      delete rest[t]
      set({ rowKeys: d.rowKeys.filter((k) => k !== t), cells: rest })
    } else {
      const keys = tiers.filter((x) => x === t || d.rowKeys.includes(x))
      set({ rowKeys: keys, cells: { ...d.cells, [t]: d.cells[t] ?? shape() } })
    }
  }
  const setAnyMode = (on: boolean) => {
    if (on === anyMode) return
    const seed = d.cells[d.rowKeys[0] ?? ''] ?? shape()
    set(on ? { rowKeys: [ANY_TIER], cells: { [ANY_TIER]: seed } }
           : { rowKeys: [...tiers], cells: Object.fromEntries(tiers.map((t) => [t, seed.map((r) => [...r])])) })
  }
  /** Copy the first tier's table to every other tier, as a starting point. */
  const copyFirst = () => {
    const first = d.rowKeys[0]
    if (!first) return
    set({ cells: Object.fromEntries(d.rowKeys.map((k) => [k, (d.cells[first] ?? []).map((r) => [...r])])) })
  }

  const unit = margin ? 'pp' : '%'
  const cellCls = `${BOX} w-[5.5rem] text-right tabular-nums pl-2 pr-6`

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <span className="text-muted">Rows by</span>
        <div role="group" aria-label="Rows by" className="inline-flex rounded-full border border-line overflow-hidden">
          {[{ on: false, label: 'Client tier' }, { on: true, label: 'Any tier' }].map((o) => (
            <button key={o.label} type="button" aria-pressed={anyMode === o.on} onClick={() => setAnyMode(o.on)}
                    className={`px-3 py-1 ${anyMode === o.on ? 'bg-ficium text-white' : 'bg-white text-ink'}`}>
              {o.label}
            </button>
          ))}
        </div>
        {!anyMode && (
          <>
            <span className="text-muted ml-2">Tiers you bid on</span>
            {/* A tier the bank no longer has can still be switched off here. */}
            {[...tiers, ...d.rowKeys.filter((k) => !tiers.includes(k))].map((t) => {
              const on = d.rowKeys.includes(t)
              return (
                <button key={t} type="button" aria-pressed={on} aria-label={`Bid on tier ${t}`}
                        onClick={() => toggleTier(t)}
                        className={`w-7 h-7 rounded-full border text-[13px] font-bold ${on
                          ? 'bg-ficium text-white border-ficium' : 'bg-white text-muted border-line line-through'}`}>
                  {t}
                </button>
              )
            })}
            {d.rowKeys.length > 1 && (
              <button type="button" className="ml-1 underline text-ficium" onClick={copyFirst}>
                Copy tier {d.rowKeys[0]} to all
              </button>
            )}
          </>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {(['amount', 'term'] as const).map((which) => {
          const bands = which === 'amount' ? d.amountBands : d.termBands
          return (
            <div key={which}>
              <div className="text-[13px] font-semibold text-ink mb-1">
                {which === 'amount' ? `Amount bands (${currency()}, from)` : 'Term bands (months, from)'}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {bands.map((b, i) => (
                  <span key={i} className="inline-flex items-center gap-1">
                    <input className={`${BOX} w-28 px-2`} inputMode="numeric" value={b} disabled={i === 0}
                           aria-label={`${which} band ${i + 1} starts at`}
                           onChange={(e) => setBand(which, i, e.target.value)} />
                    {i > 0 && (
                      <button type="button" aria-label={`Remove ${which} band ${i + 1}`} className="text-muted hover:text-red-500"
                              onClick={() => removeBand(which, i)}>
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </span>
                ))}
                {bands.length < MAX_BANDS && (
                  <button type="button" aria-label={`Add ${which} band`} onClick={() => addBand(which)}
                          className="inline-flex items-center gap-1 text-[13px] text-ficium px-2 py-1">
                    <Plus className="w-3.5 h-3.5" /> Band
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <p className="text-[13px] text-muted">
        {margin ? 'Margins in percentage points over the reference rate (may be negative). '
                : 'Rates in % a year. '}
        Leave a cell empty to not bid there. The band is set by the amount and term you offer.
      </p>

      {d.rowKeys.map((k) => (
        <div key={k} className="overflow-x-auto">
          <table className="text-[13px] border-separate border-spacing-1" aria-label={`Rates for ${k === ANY_TIER ? 'any tier' : `tier ${k}`}`}>
            <thead>
              <tr>
                <th className="text-left font-bold text-ink pr-2">{k === ANY_TIER ? 'Any tier' : `Tier ${k}${names[k] ? `, ${names[k]}` : ''}`}</th>
                {d.termBands.map((_, ti) => (
                  <th key={ti} className="font-medium text-muted whitespace-nowrap">{fmtBand(d.termBands, ti, 'mo')}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {d.amountBands.map((_, ai) => (
                <tr key={ai}>
                  <td className="text-muted whitespace-nowrap pr-2">{fmtBand(d.amountBands, ai, '')}</td>
                  {d.termBands.map((__, ti) => {
                    const v = d.cells[k]?.[ai]?.[ti] ?? ''
                    return (
                      <td key={ti}>
                        <div className="relative">
                          <input className={`${cellCls} ${v === '' ? 'bg-cream' : ''}`} inputMode="decimal" placeholder="no bid"
                                 aria-label={`${k === ANY_TIER ? 'Any tier' : `Tier ${k}`}, ${fmtBand(d.amountBands, ai, currency())}, ${fmtBand(d.termBands, ti, 'months')}`}
                                 value={v} onChange={(e) => setCell(k, ai, ti, e.target.value)} />
                          {v !== '' && <span className="absolute right-1 top-1/2 -translate-y-1/2 text-[13px] text-muted pointer-events-none">{unit}</span>}
                        </div>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  )
}
