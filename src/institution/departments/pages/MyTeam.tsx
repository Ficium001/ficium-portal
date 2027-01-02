/** My team (/my-team), for whoever checks or leads in a department, and administrators: who has what, who is away, and how each
    department does. One person's work goes to a colleague from here, all of it at once. */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Users } from 'lucide-react'
import { Btn, EmptyState, InlineAlert, Modal, SectionHeader } from '@/institution/components/primitives'
import { small } from '@/institution/client-tiers/components/Conditions'
import { timeSpent, useHours } from '@/institution/settings/lib/workCalendar'
import { PageFrame } from '@/shared/components/PageFrame'
import { useMyAccess } from '@/shared/hooks/useMyAccess'
import { locale } from '@/shared/lib/market'
import { HandOver } from '../components/HandOver'
import { ImAway } from '../components/ImAway'
import { ROLE, count, useAway, useMine, useResults, type Mine, type RequestScore, type Staff, type StepScore } from '../departments'

const day = (s: string) => new Date(s).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })

function Member({ p, me, onHandOver }: { p: Staff; /** I say that I'm away at the top of the page. */ me: boolean; onHandOver: () => void }) {
  const away = useAway()
  const has = [p.requests > 0 && count(p.requests, 'request'), p.steps > 0 && count(p.steps, 'deal step')].filter(Boolean).join(', ')
  return (
    <li className="py-2.5 text-[14px]">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-semibold text-ink">{p.name}{p.role !== 'works' && <span className="font-normal text-muted">, {ROLE[p.role].toLowerCase()}</span>}</span>
        {p.away && <span className="text-sky-800">Away{p.until ? ` until ${day(p.until)}` : ''}</span>}
        {p.role !== 'looks' && (
          <span className="ml-auto flex gap-1">
            {p.requests + p.steps > 0 && <Btn size="sm" variant="ghost" onClick={onHandOver}>Hand over</Btn>}
            {!me && <Btn size="sm" variant="ghost" loading={away.isPending} onClick={() => away.mutate({ member_id: p.id, away: !p.away, pass_on: !p.away })}>{p.away ? 'Is back' : 'Is away'}</Btn>}
          </span>
        )}
      </div>
      {p.role !== 'looks' && <p className="text-[13.5px] text-muted">{has || 'Nothing open'}{p.late > 0 && <span className="font-semibold text-red-700">, {p.late} late</span>}</p>}
      {away.isError && <InlineAlert variant="error">{away.error.message}</InlineAlert>}
    </li>
  )
}

const DAYS = [7, 30, 90, 365]
interface Head { label: string; of: (r: RequestScore & StepScore) => string | number; late?: boolean }

/** One table per kind of work: each department, and its people under it. */
function Scores({ title, note, heads, rows }: {
  title: string; note: string; heads: Head[]
  rows: { key: string; name: string; score: { people: { name: string | null }[] } }[]
}) {
  const cells = (r: unknown) => heads.map((h) => {
    const v = h.of(r as RequestScore & StepScore)
    return <td key={h.label} className={`py-2 px-3 text-right tabular-nums ${h.late && v ? 'text-red-700 font-semibold' : ''}`}>{v}</td>
  })
  return (
    <section aria-label={title}>
      <h3 className="text-[14px] font-bold text-ink mb-2">{title}</h3>
      <div className="overflow-x-auto rounded-xl border border-line bg-white">
        <table className="w-full min-w-[42rem] text-[14px]">
          <thead><tr className="text-[13px] text-muted border-b border-line"><th scope="col" className="py-2 px-3 text-left font-semibold">Department</th>
            {heads.map((h) => <th key={h.label} scope="col" className="py-2 px-3 text-right font-semibold">{h.label}</th>)}</tr></thead>
          {rows.map((d) => (
            <tbody key={d.key} className="border-b border-line last:border-0">
              <tr className="font-semibold"><th scope="row" className="py-2 px-3 text-left">{d.name}</th>{cells(d.score)}</tr>
              {d.score.people.map((p) => <tr key={p.name ?? '-'} className="text-ink/80"><th scope="row" className="py-1.5 pl-7 pr-3 text-left font-normal">{p.name ?? 'Nobody'}</th>{cells(p)}</tr>)}
            </tbody>
          ))}
        </table>
      </div>
      <p className="mt-1.5 text-[13px] text-muted">{note}</p>
    </section>
  )
}

function Results() {
  const [days, setDays] = useState(30)
  const { data, isError } = useResults(days, true)
  const open = useHours()
  const hours = (h: number | string | null) => (h == null ? '—' : `${Number(h)} h`)
  const requests = (data?.departments ?? []).flatMap((d) => (d.requests ? [{ key: d.key, name: d.name, score: d.requests }] : []))
  const steps = (data?.departments ?? []).flatMap((d) => (d.steps ? [{ key: d.key, name: d.name, score: d.steps }] : []))
  return (
    <section aria-label="How they do" className="space-y-5">
      <div className="flex flex-wrap items-center gap-2"><h2 className="text-[17px] font-bold text-ink mr-auto">How they do</h2>
        <select className={small} aria-label="Period" value={days} onChange={(e) => setDays(Number(e.target.value))}>{DAYS.map((d) => <option key={d} value={d}>Last {d} days</option>)}</select></div>
      {isError && <InlineAlert variant="error">The results could not be loaded. Please retry shortly.</InlineAlert>}
      {data && requests.length + steps.length === 0 && <p className="text-[14px] text-muted">Nothing in this time yet.</p>}
      {requests.length > 0 && <Scores title="Requests from clients" rows={requests} note="Time to offer is the middle one: half were faster." heads={[
        { label: 'Received', of: (r) => r.received }, { label: 'Waiting', of: (r) => r.waiting }, { label: 'Offers', of: (r) => r.offered }, { label: 'Won', of: (r) => r.won },
        { label: 'Declined', of: (r) => r.declined }, { label: 'Late', of: (r) => r.late, late: true }, { label: 'Time to offer', of: (r) => hours(r.hours_to_offer) }]} />}
      {steps.length > 0 && <Scores title="Steps of deals" rows={steps} note="Steps that started in this time. Time taken is the middle one, and leaves out the time the client took: that is the last column, on average per step." heads={[
        { label: 'Steps', of: (r) => r.started }, { label: 'Open', of: (r) => r.open }, { label: 'Done', of: (r) => r.done }, { label: 'Time taken', of: (r) => timeSpent(r.hours, open) },
        { label: 'Late', of: (r) => r.late, late: true }, { label: 'Sent back', of: (r) => r.sent_back }, { label: 'With the client', of: (r) => timeSpent(r.client_hours, open) }]} />}
    </section>
  )
}

export default function MyTeam() {
  const { departments } = useMine()
  const { data: mine } = useMyAccess()
  const led: Mine['departments'] = departments.filter((d) => d.leads)
  const [from, setFrom] = useState<Staff | null>(null)
  return (
    <PageFrame>
      <SectionHeader title="My team" subtitle="Who has what in your departments, and who is away. Somebody away gets nothing new, and what waits for them goes to colleagues." actions={<ImAway part="button" />} />
      <ImAway part="notice" />
      {led.length === 0 ? (
        <EmptyState icon={Users} title="No department yet" description="Once your bank has departments, you see here who has what." action={<Link to="/setup?section=team" className="font-semibold text-ficium hover:underline">People and departments</Link>} />
      ) : (
        <div className="space-y-8">
          <div className="grid md:grid-cols-2 gap-4 items-start">{led.map((d) => (
            <section key={d.key} aria-label={d.name} className="rounded-xl border border-line bg-white px-4 pt-3 pb-1.5">
              <h2 className="text-[15px] font-bold text-ink">{d.name}</h2>
              {d.people.length ? <ul className="divide-y divide-line">{d.people.map((p) => <Member key={p.id} p={p} me={p.id === mine?.member_id} onHandOver={() => setFrom(p)} />)}</ul> : <p className="py-2.5 text-[14px] text-amber-800">Nobody is in it yet.</p>}
            </section>
          ))}</div>
          <Results />
        </div>
      )}
      {from && <Modal open onClose={() => setFrom(null)} title={`Hand over what ${from.name} has`}><HandOver id={from.id} onDone={() => setFrom(null)} onCancel={() => setFrom(null)} /></Modal>}
    </PageFrame>
  )
}
