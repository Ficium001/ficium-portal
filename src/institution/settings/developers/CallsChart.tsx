/**
 * Calls over time: one bar for each hour, quarter of a day or day, failed ones on top. A bar opens
 * its calls; on a phone the first tap says what it is and the second opens them. Arrow keys move
 * between bars.
 */
import { useRef, useState } from 'react'
import { locale } from '@/shared/lib/market'
import type { Usage } from './api'
import { count } from './parts'

/** The top of the scale: a round number whose half is whole too. */
export function scale(most: number): number {
  for (let ten = 1; ; ten *= 10) for (const n of [2, 4, 10]) if (n * ten >= most) return n * ten
}

export function CallsChart({ usage, onPick }: { usage: Usage; onPick: (since: string, until: string) => void }) {
  const { bars, bar_hours, time_zone } = usage
  const [at, setAt] = useState<number | null>(null)
  const touch = useRef(false)
  const row = useRef<HTMLDivElement>(null)
  const top = scale(Math.max(...bars.map((b) => b.calls)))

  const end = (n: number) => bars[n + 1]?.at ?? new Date(new Date(bars[n]!.at).getTime() + bar_hours * 3_600_000).toISOString()
  const say = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleString(locale(), { timeZone: time_zone, ...o })
  const time = (iso: string) => say(iso, { hour: '2-digit', minute: '2-digit' })
  const name = (n: number) => {
    const day = say(bars[n]!.at, { weekday: 'short', day: 'numeric', month: 'short' })
    return bar_hours === 24 ? day : `${day}, ${time(bars[n]!.at)} to ${time(end(n))}`
  }
  const tick = (n: number) => {
    const hour = Number(say(bars[n]!.at, { hour: '2-digit', hour12: false })) % 24
    if (bar_hours === 1) return hour % 6 === 0 ? time(bars[n]!.at) : null
    if (bar_hours === 6) return hour === 0 ? say(bars[n]!.at, { weekday: 'short' }) : null
    return (bars.length - 1 - n) % 7 === 0 ? say(bars[n]!.at, { day: 'numeric', month: 'short' }) : null
  }
  const middle = (n: number) => `${((n + 0.5) / bars.length) * 100}%`
  const move = (n: number) => { row.current?.querySelectorAll('button')[Math.max(0, Math.min(n, bars.length - 1))]?.focus() }

  return (
    <figure className="mt-5">
      <figcaption className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-muted">
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[3px] bg-ficium/60" aria-hidden />Worked</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[3px] bg-bad" aria-hidden />Failed</span>
      </figcaption>
      <div className="relative mt-4 h-44 ml-9">
        {[1, 0.5, 0].map((f) => (
          <div key={f} className="absolute inset-x-0 border-t border-line" style={{ bottom: `${f * 100}%` }} aria-hidden>
            <span className="absolute right-full mr-2 -translate-y-1/2 text-[12px] tabular-nums text-muted">{(top * f).toLocaleString(locale(), { notation: top >= 10_000 ? 'compact' : 'standard' })}</span>
          </div>
        ))}
        <div ref={row} role="group" aria-label="Calls over time" className="absolute inset-0 flex" onPointerLeave={() => setAt(null)}>
          {bars.map((b, n) => (
            <button key={b.at} type="button" aria-label={`${name(n)}: ${count(b.calls, 'call')}, ${b.failed} failed`}
              tabIndex={n === (at ?? bars.length - 1) ? 0 : -1}
              className="group flex-1 min-w-0 h-full px-px flex flex-col justify-end items-center gap-[2px] rounded-sm focus-visible:outline-2 focus-visible:outline-ficium"
              onPointerDown={(e) => { touch.current = e.pointerType === 'touch' }}
              onPointerEnter={(e) => { if (e.pointerType !== 'touch') setAt(n) }}
              onFocus={() => { if (!touch.current) setAt(n) }}
              onBlur={() => setAt(null)}
              onKeyDown={(e) => { const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (step) { e.preventDefault(); touch.current = false; move(n + step) } }}
              onClick={() => { if (touch.current && at !== n) setAt(n); else if (b.calls > 0) onPick(b.at, end(n)) }}>
              {b.failed > 0 && <span className="w-full max-w-6 rounded-t-[4px] bg-bad group-hover:brightness-110" style={{ height: `${(b.failed / top) * 100}%`, minHeight: 3 }} />}
              {b.calls > b.failed && <span className={`w-full max-w-6 bg-ficium/60 group-hover:bg-ficium/80 ${b.failed ? '' : 'rounded-t-[4px]'}`} style={{ height: `${((b.calls - b.failed) / top) * 100}%`, minHeight: 3 }} />}
            </button>
          ))}
        </div>
        {at !== null && (
          <div className="absolute bottom-full mb-1 z-10 pointer-events-none -translate-x-1/2 rounded-lg bg-ink text-white px-3 py-2 text-[13px] whitespace-nowrap"
               style={{ left: `clamp(92px, ${middle(at)}, calc(100% - 92px))` }}>
            <strong className="tabular-nums">{count(bars[at]!.calls, 'call')}</strong>{bars[at]!.failed > 0 && <>, <strong className="tabular-nums">{bars[at]!.failed.toLocaleString(locale())}</strong> failed</>}
            <span className="block text-white/70">{name(at)}</span>
          </div>
        )}
      </div>
      <div className="relative h-6 ml-9 text-[12px] text-muted" aria-hidden>
        {bars.map((b, n) => { const t = tick(n); return t && <span key={b.at} className="absolute top-1.5 -translate-x-1/2 whitespace-nowrap" style={{ left: middle(n) }}>{t}</span> })}
      </div>
    </figure>
  )
}
