/** Setup › Departments — who works on a deal once a client accepts, for loans, savings and investments alike. */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Btn, ConfirmModal, InlineAlert, Modal, SectionHeader } from '@/institution/components/primitives'
import { PageFrame } from '@/shared/components/PageFrame'
import { locale } from '@/shared/lib/market'
import { getTokenPayload } from '@/shared/lib/ficiumAuth'
import { GIVE, REASSIGN, SEE, useDepartments, useSendDepartments, useVersions, type SetUp } from './departments'
import { DepartmentsEditor } from './DepartmentsEditor'

const day = (s: string) => new Date(s).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })

function InUse({ s }: { s: SetUp }) {
  const p = s.live!.policy
  const names = (ids: string[]) => ids.map((id) => s.people.find((x) => x.id === id)?.name ?? 'someone who has left').join(', ')
  return (
    <div className="space-y-3">
      {p.departments.map((d) => {
        const does = s.used_by.filter((u) => u.key === d.key)
        return (
          <section key={d.key} aria-label={d.name} className="rounded-xl border border-line bg-white p-4 text-[14px]">
            <h3 className="font-bold text-ink">{d.name}</h3>
            <dl className="mt-2 grid sm:grid-cols-[7rem_1fr] gap-x-4 gap-y-1.5">
              <dt className="text-muted">Does</dt><dd>{does.length ? [...new Set(does.map((u) => `${u.stage} (${u.workflow})`))].join(', ') : 'No step yet'}</dd>
              <dt className="text-muted">Heads</dt><dd>{names(d.heads)}</dd>
              {d.people.length > 0 && <><dt className="text-muted">People</dt><dd>{names(d.people)}</dd></>}
              {d.checkers.length > 0 && <><dt className="text-muted">Checkers</dt><dd>{names(d.checkers)}</dd></>}
              <dt className="text-muted">Work</dt><dd>{GIVE[d.give]}</dd>
            </dl>
          </section>
        )
      })}
      <dl className="rounded-xl border border-line bg-white p-4 grid sm:grid-cols-[16rem_1fr] gap-x-4 gap-y-1.5 text-[14px]">
        <dt className="text-muted">Who can give a step to someone else</dt><dd>{REASSIGN[p.reassign]}</dd>
        <dt className="text-muted">Who sees a deal</dt><dd>{SEE[p.see]}</dd>
      </dl>
    </div>
  )
}

function History({ onClose }: { onClose: () => void }) {
  const { data, isLoading } = useVersions()
  return (
    <Modal open onClose={onClose} title="Departments: history" width="max-w-3xl">
      {isLoading ? <p className="text-[13.5px] text-muted">Loading…</p> : !data?.length ? <p className="text-[13.5px] text-muted">Nothing yet.</p> : (
        <div className="space-y-2">
          {data.map((v) => (
            <details key={v.version_no} className="rounded-xl border border-line px-4 py-3 text-[13.5px]">
              <summary className="cursor-pointer"><span className="font-semibold">Version {v.version_no}</span>{v.is_live && ', in use'}, from {day(v.live_from)}{v.none && ': no departments'}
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
  return getTokenPayload()?.user_role === 'institution_admin' ? <SetUpPage /> : <InlineAlert variant="info">Only an administrator can set up departments.</InlineAlert>
}

function SetUpPage() {
  const { data, isLoading, isError } = useDepartments()
  const [editing, setEditing] = useState(false)
  const [open, setOpen] = useState<'history' | 'off' | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const sent = (pending: boolean) => { setEditing(false); setOpen(null); setDone(pending ? 'Sent. It takes effect when a second person approves it.' : 'Done. It is in use now.') }
  const off = useSendDepartments(sent)
  if (isLoading) return <p className="text-[14px] text-muted">Loading…</p>
  if (isError || !data) return <InlineAlert variant="error">Departments could not be loaded. Please retry shortly.</InlineAlert>
  if (editing) return <DepartmentsEditor state={data} start={data.live?.policy ?? data.starter} onClose={() => setEditing(false)} onSent={sent} />
  const { live, pending } = data
  const idle = live?.policy.departments.filter((d) => !data.used_by.some((u) => u.key === d.key)) ?? []
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="text-[14px] text-muted max-w-[68ch]">
          {live ? <>Version {live.version_no}, in use since {day(live.live_from)}{live.approved_by && `, approved by ${live.approved_by}`}. Clients never see it.</>
            : <>Anyone who works on deals can do any step now. Set up your departments, such as Sales, Credit risk or Legal, then say in <Link to="/setup?section=workflows" className="font-semibold underline">Deal workflows</Link> which one does each step. Every step then has a person, and a checker who is someone else.</>}
        </p>
        <div className="flex flex-wrap gap-2">
          {live && <Btn size="sm" variant="ghost" onClick={() => setOpen('history')}>History</Btn>}
          {!pending && live && data.used_by.length === 0 && <Btn size="sm" variant="ghost" onClick={() => setOpen('off')}>Work without departments</Btn>}
          {!pending && <Btn size="sm" onClick={() => { setDone(null); setEditing(true) }}>{live ? 'Change' : 'Set up departments'}</Btn>}
        </div>
      </div>
      {done && !pending && <InlineAlert variant="success" onDismiss={() => setDone(null)}>{done}</InlineAlert>}
      {pending && (
        <InlineAlert variant="warning">
          <p className="font-semibold">A change waits for a second person</p>
          <p className="mt-1">{pending.maker_name ?? 'A colleague'} asked on {day(pending.created_at)}{pending.reason && `: ${pending.reason}`}. Until then nothing changes. <Link to="/inbox?section=internal" className="font-semibold underline">Open approvals</Link></p>
        </InlineAlert>
      )}
      {idle.length > 0 && !pending && <InlineAlert variant="info">{idle.map((d) => d.name).join(', ')}: no step yet. Choose what {idle.length > 1 ? 'they do' : 'it does'} in <Link to="/setup?section=workflows" className="font-semibold underline">Deal workflows</Link>.</InlineAlert>}
      {live && <InUse s={data} />}
      {open === 'history' && <History onClose={() => setOpen(null)} />}
      {open === 'off' && (
        <ConfirmModal open onClose={() => setOpen(null)} onConfirm={() => off.mutate({ policy: null })} title="Work without departments?" confirmLabel="Send for approval" variant="warning" isPending={off.isPending}
          description={off.isError ? off.error.message : 'Once a second person approves, anyone who works on deals can do any step again.'} />
      )}
    </div>
  )
}

export default function Departments() {
  return (
    <PageFrame narrow>
      <SectionHeader title="Departments" subtitle="Who works on the steps of a deal, who checks them, and who gives out the work." />
      <Content />
    </PageFrame>
  )
}
