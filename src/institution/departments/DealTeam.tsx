/** For heads and administrators, on Deals: how long each department takes, who has what, and who is away. */
import { useState } from 'react'
import { small } from '@/institution/client-tiers/components/Conditions'
import { TeamMember } from '@/institution/sections/components/TeamMember'
import { useDepartmentResults, useMyDepartments } from './departments'

/** 30 → "30 h", 100 → "4.2 days" */
const took = (h: number | string | null) => (h == null ? '—' : Number(h) < 48 ? `${Number(h)} h` : `${Math.round(Number(h) / 2.4) / 10} days`)

export function DealTeam() {
  const { departments } = useMyDepartments()
  const [days, setDays] = useState(90)
  const { data } = useDepartmentResults(days)
  const cells = (r: NonNullable<typeof data>['departments'][number]['people'][number] | NonNullable<typeof data>['departments'][number]) =>
    [r.started, r.open, r.done, took(r.hours), r.late, r.sent_back, took(r.client_hours)].map((v, i) => <td key={i} className={`py-2 px-3 text-right tabular-nums ${i === 4 && r.late ? 'text-red-700 font-semibold' : ''}`}>{v}</td>)
  return (
    <div className="space-y-6">
      <section aria-label="Results">
        <div className="flex flex-wrap items-center gap-2 mb-2 text-[14px]">
          <h2 className="font-bold text-ink mr-auto">How long each department takes</h2>
          <select className={small} aria-label="Period" value={days} onChange={(e) => setDays(Number(e.target.value))}>{[7, 30, 90, 365].map((d) => <option key={d} value={d}>Last {d} days</option>)}</select>
        </div>
        <div className="overflow-x-auto rounded-xl border border-line bg-white">
          <table className="w-full min-w-[46rem] text-[14px]">
            <thead><tr className="text-[13px] text-muted border-b border-line"><th scope="col" className="py-2 px-3 text-left font-semibold">Department</th>
              {['Steps', 'Open', 'Done', 'Time taken', 'Late', 'Sent back', 'With the client'].map((x) => <th key={x} scope="col" className="py-2 px-3 text-right font-semibold">{x}</th>)}</tr></thead>
            {data?.departments.map((d) => (
              <tbody key={d.key} className="border-b border-line last:border-0">
                <tr className="font-semibold"><th scope="row" className="py-2 px-3 text-left">{d.name}</th>{cells(d)}</tr>
                {d.people.map((p) => <tr key={p.name ?? '-'} className="text-ink/80"><th scope="row" className="py-1.5 pl-7 pr-3 text-left font-normal">{p.name ?? 'Nobody'}</th>{cells(p)}</tr>)}
              </tbody>
            ))}
          </table>
        </div>
        <p className="mt-1.5 text-[13px] text-muted">Steps that started in this time. Time taken is the middle one: half were faster. It leaves out the time the client took, which is the last column, on average per step.</p>
      </section>
      <section aria-label="People" className="space-y-3">
        <h2 className="font-bold text-ink text-[14px]">Who is here</h2>
        <p className="text-[13.5px] text-muted max-w-[68ch]">Someone away gets nothing new, and what waits for them goes to a colleague.</p>
        <div className="grid sm:grid-cols-2 gap-4">
          {departments.filter((d) => d.head).map((d) => (
            <div key={d.key} className="rounded-xl border border-line bg-white px-4 py-3"><h3 className="font-semibold text-ink text-[14px]">{d.name}</h3>
              <ul className="divide-y divide-line">{d.people.map((p) => <TeamMember key={p.id} p={p} />)}</ul></div>
          ))}
        </div>
      </section>
    </div>
  )
}
