/** Setup › Sections — which part of the bank gets which request, and who in it. Without a set-up, everyone shares one list. */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Btn, ConfirmModal, InlineAlert, Modal, SectionHeader } from '@/institution/components/primitives'
import { PageFrame } from '@/shared/components/PageFrame'
import { conditionWords } from '@/institution/client-tiers/lib/tiers'
import { locale } from '@/shared/lib/market'
import { portalApi } from '@/shared/lib/portalApi'
import { hoursWords, useHours } from '@/institution/settings/lib/workCalendar'
import { GIVE, OFFER, SEE, TELL, lateWords, type Person, type Policy, type Version } from '../lib/sections'
import { SECTIONS_KEY, useSetUp } from '../hooks'
import { SectionsEditor } from '../components/SectionsEditor'

const day = (s: string) => new Date(s).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })

function PolicyView({ p, people }: { p: Policy; people: Person[] }) {
  const open = useHours()
  const names = (ids: string[]) => ids.map((id) => people.find((x) => x.id === id)?.name ?? 'someone who has left').join(', ') || 'Nobody yet'
  return (
    <div className="space-y-4">
      {p.sections.map((s) => {
        const gets = p.rules.map((r, i) => ({ r, n: i + 1 })).filter(({ r }) => r.section === s.key)
        return (
          <section key={s.key} aria-label={s.name} className="rounded-xl border border-line bg-white p-4 text-[14px]">
            <h3 className="font-bold text-ink">{s.name}</h3>
            <dl className="mt-2 grid sm:grid-cols-[9rem_1fr] gap-x-4 gap-y-1.5">
              <dt className="text-muted">Gets</dt>
              <dd><ul>{gets.map(({ r, n }) => <li key={n}>Rule {n}. {r.when.map(conditionWords).join('; ')}</li>)}{p.default === s.key && <li>Everything no rule fits</li>}{!gets.length && p.default !== s.key && <li>Only what is moved to it</li>}</ul></dd>
              <dt className="text-muted">Heads</dt><dd>{names(s.heads)}</dd>
              <dt className="text-muted">People</dt><dd>{names(s.people)}</dd>
              <dt className="text-muted">Shared</dt><dd>{GIVE[s.give]}. They see: {SEE[s.see].toLowerCase()}.</dd>
              <dt className="text-muted">Offers</dt><dd>{OFFER[s.offer]}. {s.auto ? 'Automatic offers can answer too.' : 'No automatic offers.'}</dd>
              <dt className="text-muted">Alerts</dt><dd>{TELL[s.tell]}. {lateWords(s, p.sections)}.</dd>
            </dl>
          </section>
        )
      })}
      <dl className="rounded-xl border border-line bg-white p-4 grid sm:grid-cols-[16rem_1fr] gap-x-4 gap-y-1.5 text-[14px]">
        <dt className="text-muted">People in no section see</dt><dd>{{ all: 'Every request', default: 'Only the section that takes the rest', none: 'No request' }[p.others]}</dd>
        <dt className="text-muted">Administrators</dt><dd>{p.admins ? 'See every section' : 'Like everyone else'}</dd>
        <dt className="text-muted">Moving a request</dt><dd>{p.pass_on === 'heads' ? 'Heads of section' : 'Anyone in the section'}</dd>
        <dt className="text-muted">Once it is a deal</dt><dd>{p.deals === 'all' ? 'Everyone who works on deals sees it' : 'Only the section, and whoever must act on it'}</dd>
        <dt className="text-muted">Hours to answer count</dt><dd>{p.hours ? `In your working hours: ${hoursWords(open)}` : 'Day and night'}</dd>
      </dl>
    </div>
  )
}

function History({ onClose }: { onClose: () => void }) {
  const { data, isLoading } = useQuery({ queryKey: [...SECTIONS_KEY, 'history'], queryFn: () => portalApi.get<Version[]>('/institution/sections/history') })
  return (
    <Modal open onClose={onClose} title="Sections: history" width="max-w-3xl">
      {isLoading ? <p className="text-[13.5px] text-muted">Loading…</p> : (
        <div className="space-y-2">
          {data?.map((v) => (
            <details key={v.version_no} className="rounded-xl border border-line px-4 py-3 text-[13.5px]">
              <summary className="cursor-pointer"><span className="font-semibold">Version {v.version_no}</span>{v.is_live && ', in use'}, from {day(v.live_from)}{v.shared_list && ': one shared list'}
                {v.asked_by && <span className="text-muted">. Asked by {v.asked_by}{v.approved_by && `, approved by ${v.approved_by}`}</span>}</summary>
              <dl className="mt-3 space-y-2">{v.changes?.map((c) => <div key={c.field}><dt className="font-semibold">{c.field}</dt>{c.before && <dd className="text-muted line-through">{c.before}</dd>}<dd>{c.after}</dd></div>)}</dl>
            </details>
          ))}
        </div>
      )}
    </Modal>
  )
}

function Content() {
  const qc = useQueryClient()
  const { data, isLoading, isError } = useSetUp()
  const [editing, setEditing] = useState(false)
  const [open, setOpen] = useState<'history' | 'off' | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const sent = (pending: boolean) => { setEditing(false); setOpen(null); setDone(pending ? 'Sent. It takes effect when a second person approves it.' : 'Done. It is in use now.') }
  const off = useMutation({ mutationFn: () => portalApi.put<{ pending: boolean }>('/institution/sections', { policy: null }), onSuccess: async (r) => { await qc.invalidateQueries(); sent(r.pending) } })

  if (isLoading) return <p className="text-[14px] text-muted">Loading…</p>
  if (isError || !data) return <InlineAlert variant="error">Sections could not be loaded. Please retry shortly.</InlineAlert>
  if (editing) return <SectionsEditor state={data} start={data.live?.policy ?? data.starter} onClose={() => setEditing(false)} onSent={sent} />
  const { live, pending } = data
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="text-[14px] text-muted max-w-[68ch]">
          {live ? <>Version {live.version_no}, in use since {day(live.live_from)}{live.approved_by && `, approved by ${live.approved_by}`}. Clients never see it.</>
            : <>Everyone shares one list now. Set up your sections, such as Retail, Corporate or Private banking, and each request goes to the right one by your own rules. Other sections don’t see it.</>}
        </p>
        <div className="flex flex-wrap gap-2">
          {data.ever_set && <Btn size="sm" variant="ghost" onClick={() => setOpen('history')}>History</Btn>}
          {!pending && live && <Btn size="sm" variant="ghost" onClick={() => setOpen('off')}>Go back to one list</Btn>}
          {!pending && <Btn size="sm" onClick={() => { setDone(null); setEditing(true) }}>{live ? 'Change' : 'Set up sections'}</Btn>}
        </div>
      </div>
      {done && !pending && <InlineAlert variant="success" onDismiss={() => setDone(null)}>{done}</InlineAlert>}
      {pending && (
        <InlineAlert variant="warning">
          <p className="font-semibold">A change waits for a second person</p>
          <p className="mt-1">{pending.maker_name ?? 'A colleague'} asked on {day(pending.created_at)}{pending.reason && `: ${pending.reason}`}. Until then nothing changes. <Link to="/inbox?section=internal" className="font-semibold underline">Open approvals</Link></p>
          {pending.effect && <p className="mt-1">{pending.effect}</p>}
        </InlineAlert>
      )}
      {live && <PolicyView p={live.policy} people={data.people} />}
      {data.used_by.length > 0 && (
        <section aria-label="Rules that name sections" className="text-[14px]">
          <h3 className="font-bold text-ink">Rules that name sections</h3>
          <ul className="mt-1.5 space-y-1 text-ink/80">{data.used_by.map((r) => <li key={r.kind + r.name}>{r.kind === 'approval' ? 'Credit approval' : 'Automatic offers'}: {r.name}{!r.live && ', not running'}</li>)}</ul>
        </section>
      )}
      {open === 'history' && <History onClose={() => setOpen(null)} />}
      {open === 'off' && (
        <ConfirmModal open onClose={() => setOpen(null)} onConfirm={() => off.mutate()} title="Go back to one shared list?" confirmLabel="Send for approval" variant="warning" isPending={off.isPending}
          description={off.isError ? off.error.message : 'Once a second person approves, everyone who works on requests sees all of them again, private clients included.'} />
      )}
    </div>
  )
}

export default function Sections() {
  return (
    <PageFrame narrow>
      <SectionHeader title="Sections" subtitle="Send each request to the right part of your bank." />
      <Content />
    </PageFrame>
  )
}
