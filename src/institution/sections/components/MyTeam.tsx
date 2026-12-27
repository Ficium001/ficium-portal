/** For heads and administrators: who is here and who is away, how each section and person does. */
import { useState } from 'react'
import { Btn, InlineAlert } from '@/institution/components/primitives'
import { small } from '@/institution/client-tiers/components/Conditions'
import { locale } from '@/shared/lib/market'
import { useAway, useMySections, useResults } from '../hooks'
import type { Results, Staff } from '../lib/sections'

const day = (s: string) => new Date(s).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })
const hours = (h: number | string | null) => (h == null ? '—' : `${Number(h)} h`)
type Score = Omit<Results['sections'][number], 'people' | 'key' | 'name'>

const Cells = ({ r }: { r: Score }) => (
  <>{[r.received, r.waiting, r.offered, r.won, r.declined, r.late, hours(r.hours_to_offer)].map((v, i) => <td key={i} className={`py-2 px-3 text-right tabular-nums ${i === 5 && r.late ? 'text-red-700 font-semibold' : ''}`}>{v}</td>)}</>
)

function Person({ p }: { p: Staff }) {
  const away = useAway()
  return (
    <li className="flex flex-wrap items-center gap-2 py-1.5 text-[14px]">
      <span className="text-ink">{p.name}{p.head && <span className="text-muted">, head</span>}</span>
      <span className="text-muted">{p.waiting} waiting{p.away ? `, away${p.until ? ` until ${day(p.until)}` : ''}` : ''}</span>
      <Btn size="sm" variant="ghost" className="ml-auto" loading={away.isPending} onClick={() => away.mutate({ member_id: p.id, away: !p.away, pass_on: !p.away })}>{p.away ? 'Is back' : 'Is away'}</Btn>
      {away.isError && <InlineAlert variant="error">{away.error.message}</InlineAlert>}
    </li>
  )
}

export function MyTeam() {
  const mine = useMySections()
  const [days, setDays] = useState(30)
  const led = mine.sections.filter((s) => s.head)
  const { data } = useResults(days, led.length > 0)
  return (
    <div className="space-y-6">
      <section aria-label="Results">
        <div className="flex flex-wrap items-center gap-2 mb-2 text-[14px]">
          <h2 className="font-bold text-ink mr-auto">How each section does</h2>
          <select className={small} aria-label="Period" value={days} onChange={(e) => setDays(Number(e.target.value))}>{[7, 30, 90, 365].map((d) => <option key={d} value={d}>Last {d} days</option>)}</select>
        </div>
        <div className="overflow-x-auto rounded-xl border border-line bg-white">
          <table className="w-full min-w-[44rem] text-[14px]">
            <thead><tr className="text-[13px] text-muted border-b border-line"><th scope="col" className="py-2 px-3 text-left font-semibold">Section</th>
              {['Received', 'Waiting', 'Offers', 'Won', 'Declined', 'Late', 'Time to offer'].map((x) => <th key={x} scope="col" className="py-2 px-3 text-right font-semibold">{x}</th>)}</tr></thead>
            {data?.sections.map((s) => (
              <tbody key={s.key} className="border-b border-line last:border-0">
                <tr className="font-semibold"><th scope="row" className="py-2 px-3 text-left">{s.name}</th><Cells r={s} /></tr>
                {s.people.map((p) => <tr key={p.name ?? '-'} className="text-ink/80"><th scope="row" className="py-1.5 pl-7 pr-3 text-left font-normal">{p.name ?? 'Nobody'}</th><Cells r={p} /></tr>)}
              </tbody>
            ))}
          </table>
        </div>
        <p className="mt-1.5 text-[13px] text-muted">Time to offer is the middle one: half were faster.</p>
      </section>
      <section aria-label="People" className="space-y-3">
        <h2 className="font-bold text-ink text-[14px]">Who is here</h2>
        <p className="text-[13.5px] text-muted max-w-[68ch]">Someone away gets nothing new, and what waits for them goes to a colleague.</p>
        <div className="grid sm:grid-cols-2 gap-4">
          {led.map((s) => <div key={s.key} className="rounded-xl border border-line bg-white px-4 py-3"><h3 className="font-semibold text-ink text-[14px]">{s.name}</h3><ul className="divide-y divide-line">{s.people.map((p) => <Person key={p.id} p={p} />)}</ul></div>)}
        </div>
      </section>
    </div>
  )
}
