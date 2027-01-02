/** The one list: every department, who is in it, what its people open. Changes are collected here and sent together, once. */
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Plus, Users } from 'lucide-react'
import { Btn, EmptyState, FormField, InlineAlert, Modal, inputCls } from '@/institution/components/primitives'
import { Chips } from '@/institution/client-tiers/components/Conditions'
import { dateTime } from '@/institution/bids/lib/bids'
import { useIsAdmin } from '@/shared/hooks/useMyAccess'
import {
  EMPTY, NO_DRAFTS, ROLE, USUAL, asChange, checkChange, count, inNoDepartment, keep, keyFor, nameOf, opensWords, overtaken, useDepartments, useDrafts, usePast, useSendChange, withDrafts,
  type Department, type Drafts, type Listed, type Person, type SetUp,
} from '../departments'
import { DepartmentForm } from './DepartmentForm'
import { Waiting } from './Waiting'

/** "Anna Ramdin (head), Ravi Patel, and 3 more": whoever leads first. */
function peopleWords(d: Department, people: Person[], most = 5): string {
  const order = ['head', 'checks', 'works', 'looks']
  const named = [...d.people].sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role)).map((x) => {
    const p = people.find((y) => y.id === x.id)
    return `${p ? nameOf(p) : 'Someone who has left'}${x.role === 'works' ? '' : ` (${ROLE[x.role].toLowerCase()})`}`
  })
  return named.length === 0 ? 'Nobody yet' : named.length <= most + 1 ? named.join(', ') : `${named.slice(0, most).join(', ')} and ${named.length - most} more`
}

const TAG = { new: 'New, not sent', changed: 'Changed, not sent', removed: 'To be removed, not sent' }

function Card({ d, all, people, products, onOpen, onKeepIt }: {
  d: ReturnType<typeof withDrafts>[number]; all: Department[]; people: Person[]; products: SetUp['products']; onOpen?: () => void; onKeepIt: () => void
}) {
  const waiting = [d.requests && count(d.requests, 'request'), d.steps && count(d.steps, 'deal step')].filter(Boolean).join(' and ')
  return (
    <li className={`rounded-xl border bg-white px-4 py-3.5 ${d.draft ? 'border-amber-300' : 'border-line'} ${d.draft === 'removed' ? 'opacity-70' : ''}`}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-bold text-ink">{d.name || 'A department without a name'}{d.draft && <span className="ml-2 text-[13px] font-semibold text-amber-800">{TAG[d.draft]}</span>}</h3>
          {d.about && <p className="text-[13.5px] text-muted">{d.about}</p>}
        </div>
        {d.draft === 'removed' ? <Btn size="sm" variant="ghost" onClick={onKeepIt}>Keep it</Btn> : onOpen && <Btn size="sm" variant="secondary" onClick={onOpen}>Change</Btn>}
      </div>
      <dl className="mt-2.5 grid sm:grid-cols-[6.5rem_1fr] gap-x-3 gap-y-0.5 sm:gap-y-1.5 text-[14px] text-ink [&>dt]:text-muted [&>dt]:text-[13px] sm:[&>dt]:text-[14px] [&>dd]:mb-1.5 sm:[&>dd]:mb-0">
        <dt>People</dt><dd className={d.people.length ? '' : 'text-amber-800'}>{peopleWords(d, people)}</dd>
        <dt>Opens</dt><dd>{opensWords(all, [{ key: d.key, role: 'works' }]) || 'Nothing yet'}</dd>
        {d.products && <><dt>Products</dt><dd>{d.products.map((x) => products.find((p) => p.id === x)?.label ?? 'One you no longer offer').join(', ')}</dd></>}
        {waiting && <><dt>Open now</dt><dd>{waiting}</dd></>}
      </dl>
    </li>
  )
}

/** What would happen, before it is sent. */
function Review({ drafts, live, onClose, onSent }: { drafts: Drafts; live: Listed[]; onClose: () => void; onSent: (pending: boolean) => void }) {
  const change = asChange(drafts)
  const check = useQuery({ queryKey: ['departments-check', change], queryFn: () => checkChange(change), staleTime: 0, gcTime: 0, retry: false, refetchOnWindowFocus: false })
  const send = useSendChange()
  const [reason, setReason] = useState('')
  const late = overtaken(live, drafts)
  const c = check.data
  return (
    <Modal open onClose={onClose} title="What changes" width="max-w-2xl">
      <div className="space-y-4">
        {check.isLoading ? <p className="text-[14px] text-muted">Checking who would open what…</p>
          : check.isError ? <InlineAlert variant="error">{check.error.message}</InlineAlert>
          : c?.problem ? <InlineAlert variant="warning">{c.problem}</InlineAlert> : (
            <>
              {late.length > 0 && <InlineAlert variant="warning">Someone else changed {late.join(' and ')} after you began. What you send replaces their version.</InlineAlert>}
              <ul className="text-[14px] text-ink space-y-1">{withDrafts(live, drafts).filter((d) => d.draft).map((d) => (
                <li key={d.key}><span className="font-semibold">{d.name}</span>: {d.draft === 'new' ? 'new' : d.draft === 'changed' ? 'changed' : 'removed'}{d.draft === 'removed' && drafts.remove[d.key] && `, its open work goes to ${live.find((x) => x.key === drafts.remove[d.key])?.name}`}</li>
              ))}</ul>
              <section aria-label="What it means for each person">
                <h3 className="text-[14px] font-bold text-ink">What it means for each person</h3>
                {c?.effect.length ? (
                  <dl className="mt-1.5 divide-y divide-line border-y border-line text-[14px]">{c.effect.map((e, i) => (
                    <div key={i} className="py-2 sm:grid sm:grid-cols-[11rem_1fr] sm:gap-4"><dt className="font-semibold text-ink">{e.name}</dt><dd className="text-ink/80">{e.said}</dd></div>
                  ))}</dl>
                ) : <p className="mt-1 text-[14px] text-muted">Nobody opens more or less than today.</p>}
              </section>
              <FormField label="Why" hint="Whoever approves it reads this.">
                <input className={inputCls} aria-label="Why" maxLength={500} placeholder="Optional" value={reason} onChange={(e) => setReason(e.target.value)} />
              </FormField>
            </>
          )}
        {send.isError && <InlineAlert variant="error">{send.error.message}</InlineAlert>}
        <div className="flex flex-wrap gap-2">
          <Btn disabled={!c || !!c.problem} loading={send.isPending} onClick={() => send.mutate({ ...change, reason: reason.trim() || undefined }, { onSuccess: (r) => onSent(r.pending) })}>Send for approval</Btn>
          <Btn variant="ghost" onClick={onClose}>Back</Btn>
        </div>
      </div>
    </Modal>
  )
}

function AddSome({ all, onOwn, onAdd, onClose }: { all: Department[]; onOwn: () => void; onAdd: (names: string[]) => void; onClose: () => void }) {
  const left = USUAL.filter((u) => !all.some((d) => d.name.toLowerCase() === u.name.toLowerCase())).map((u) => u.name)
  const [on, setOn] = useState<string[]>([])
  return (
    <Modal open onClose={onClose} title="Add departments">
      <div className="space-y-4">
        {left.length > 0 && <div><p className="text-[14px] text-ink mb-2">Start from the usual ones. You can change everything about them.</p><Chips label="Usual departments" all={left} on={on} name={(x) => x} onChange={setOn} /></div>}
        <div className="flex flex-wrap gap-2">
          {left.length > 0 && <Btn disabled={!on.length} onClick={() => onAdd(on)}>{on.length > 1 ? `Add ${on.length}` : 'Add'}</Btn>}
          <Btn variant="secondary" onClick={onOwn}>One of your own</Btn>
        </div>
      </div>
    </Modal>
  )
}

function Remove({ d, others, onRemove, onClose }: { d: Listed; others: Department[]; onRemove: (to: string | null) => void; onClose: () => void }) {
  const [to, setTo] = useState('')
  const busy = d.requests + d.steps > 0
  return (
    <Modal open onClose={onClose} title={`Remove ${d.name}?`}>
      <div className="space-y-4 text-[14px] text-ink">
        <p>Its people stay in the bank and keep what their other departments open. What it did stays on record.</p>
        {d.used_by.length > 0 && <InlineAlert variant="warning">First choose another department in: {d.used_by.map((u) => u.what).join(', ')}.</InlineAlert>}
        {busy && (
          <FormField label={`Who takes its ${[d.requests && count(d.requests, 'request'), d.steps && count(d.steps, 'deal step')].filter(Boolean).join(' and ')}`} required>
            <select className={inputCls} aria-label="Department that takes its open work" value={to} onChange={(e) => setTo(e.target.value)}>
              <option value="" disabled>Choose a department</option>{others.map((o) => <option key={o.key} value={o.key}>{o.name}</option>)}
            </select>
          </FormField>
        )}
        <div className="flex gap-2"><Btn variant="danger" disabled={busy && !to} onClick={() => onRemove(to || null)}>Remove</Btn><Btn variant="ghost" onClick={onClose}>Cancel</Btn></div>
      </div>
    </Modal>
  )
}

function History({ onClose }: { onClose: () => void }) {
  const { data, isLoading } = usePast()
  return (
    <Modal open onClose={onClose} title="People and departments: history" width="max-w-3xl">
      {isLoading ? <p className="text-[14px] text-muted">Loading…</p> : !data?.length ? <p className="text-[14px] text-muted">No changes yet.</p> : (
        <ol className="divide-y divide-line text-[14px]">{data.map((v) => (
          <li key={v.id} className="py-3">
            <p><span className="font-semibold text-ink">{v.label ?? 'A change'}</span> <span className="text-muted">{dateTime(v.at)}{v.asked_by && `, asked by ${v.asked_by}`}{v.approved_by && `, approved by ${v.approved_by}`}</span></p>
            {v.changes?.map((c, i) => <p key={i} className="mt-0.5 text-ink/80">{c.field}: {c.before ? `${c.before} → ${c.after ?? 'none'}` : c.after}</p>)}
          </li>
        ))}</ol>
      )}
    </Modal>
  )
}

type Open = { kind: 'form'; d: Department } | { kind: 'remove'; d: Listed } | { kind: 'add' | 'review' | 'history' } | null

export function DepartmentsTab({ people, onPeople }: { people: Person[]; /** Show who is in no department. */ onPeople: () => void }) {
  const { data, isLoading, isError } = useDepartments()
  const isAdmin = useIsAdmin()
  const [drafts, setDrafts] = useDrafts()
  const [open, setOpen] = useState<Open>(null)
  const [done, setDone] = useState<string | null>(null)
  if (isLoading) return <p className="text-[14px] text-muted">Loading…</p>
  if (isError || !data) return <InlineAlert variant="error">Your departments could not be loaded. Please retry shortly.</InlineAlert>

  const list = withDrafts(data.departments, drafts)
  const staying = list.filter((d) => d.draft !== 'removed')
  const live = (key: string) => data.departments.find((d) => d.key === key) ?? null
  const changes = Object.keys(drafts.save).filter((k) => !(k in drafts.remove)).length + Object.keys(drafts.remove).length
  const can = isAdmin && !data.pending
  const key = (name: string, more: string[] = []) => keyFor(name, [...data.gone, ...list.map((d) => d.key), ...more])
  // Somebody a draft puts in a department is no longer without one.
  const nowhere = people.filter((p) => inNoDepartment(p) && !staying.some((d) => d.people.some((x) => x.id === p.id))).length
  const without = (k: string): Drafts => {
    const { [k]: _, ...save } = drafts.save, { [k]: __, ...remove } = drafts.remove
    return { save, remove }
  }

  if (open?.kind === 'form') {
    const { d } = open, own = live(d.key)
    return (
      <div className="space-y-5">
        <h2 className="font-display text-[20px] font-bold text-ink">{own?.name ?? (d.name || 'New department')}</h2>
        <DepartmentForm start={d} state={data} people={people} others={staying.filter((o) => o.key !== d.key)} onCancel={() => setOpen(null)}
          onKeep={(next) => { setDrafts(keep(drafts, next.key ? next : { ...next, key: key(next.name) }, own)); setOpen(null) }}
          onRemove={!d.key ? undefined : own ? () => setOpen({ kind: 'remove', d: own }) : () => { setDrafts(without(d.key)); setOpen(null) }} />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="text-[14px] text-muted max-w-[62ch]">A department says what its people open, what work they get and what they sign off.</p>
        <div className="flex gap-2">
          <Btn size="sm" variant="ghost" onClick={() => setOpen({ kind: 'history' })}>History</Btn>
          {can && list.length > 0 && <Btn size="sm" icon={Plus} onClick={() => { setDone(null); setOpen({ kind: 'add' }) }}>Add a department</Btn>}
        </div>
      </div>
      {done && <InlineAlert variant="success" onDismiss={() => setDone(null)}>{done}</InlineAlert>}
      {data.pending && <Waiting p={data.pending} />}
      {data.problems.length > 0 && <InlineAlert variant="warning">{data.problems.length === 1 ? data.problems[0] : <ul className="list-disc pl-4 space-y-0.5">{data.problems.map((p) => <li key={p}>{p}</li>)}</ul>}</InlineAlert>}

      {nowhere > 0 && list.length > 0 && (
        <InlineAlert variant="warning">{count(nowhere, 'person is', 'people are')} in no department, so they open nothing. <button type="button" className="font-semibold underline" onClick={onPeople}>See who</button></InlineAlert>
      )}

      {list.length === 0 ? (
        <EmptyState icon={Users} title="No departments yet" description="Add the ones your bank has, like Retail banking, Credit risk or Legal, and put people in them."
          action={can && <Btn icon={Plus} onClick={() => setOpen({ kind: 'add' })}>Add departments</Btn>} />
      ) : (
        <ul className="space-y-3">{list.map((d) => (
          <Card key={d.key} d={d} all={staying} people={people} products={data.products} onOpen={can ? () => { setDone(null); setOpen({ kind: 'form', d }) } : undefined} onKeepIt={() => setDrafts(without(d.key))} />
        ))}</ul>
      )}

      {changes > 0 && can && (
        <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 shadow-lift text-[14px] text-amber-900">
          <span className="mr-auto font-semibold">{count(changes, 'change')} not sent yet</span>
          <Btn size="sm" variant="ghost" onClick={() => setDrafts(NO_DRAFTS)}>Undo all</Btn>
          <Btn size="sm" onClick={() => setOpen({ kind: 'review' })}>Review and send</Btn>
        </div>
      )}

      {open?.kind === 'add' && (
        <AddSome all={staying} onClose={() => setOpen(null)} onOwn={() => setOpen({ kind: 'form', d: EMPTY })} onAdd={(names) => {
          const made: string[] = []
          setDrafts(names.reduce((all, name) => {
            const k = key(name, made); made.push(k)
            return keep(all, { ...EMPTY, ...USUAL.find((u) => u.name === name)!, key: k }, null)
          }, drafts))
          setOpen(null)
        }} />
      )}
      {open?.kind === 'remove' && <Remove d={open.d} others={staying.filter((o) => o.key !== open.d.key)} onClose={() => setOpen(null)} onRemove={(to) => { const k = open.d.key, w = without(k); setDrafts({ ...w, remove: { ...w.remove, [k]: to } }); setOpen(null) }} />}
      {open?.kind === 'review' && <Review drafts={drafts} live={data.departments} onClose={() => setOpen(null)} onSent={(pending) => { setDrafts(NO_DRAFTS); setOpen(null); setDone(pending ? 'Sent. It takes effect when a second person approves it.' : 'Done. It is in use now.') }} />}
      {open?.kind === 'history' && <History onClose={() => setOpen(null)} />}
    </div>
  )
}
