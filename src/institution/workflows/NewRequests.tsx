/** Which department gets a new request, and who may pass work on. For administrators; part of Work sharing. GET / PUT /institution/work. */
import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Btn, FormField, InlineAlert, Modal, inputCls } from '@/institution/components/primitives'
import { DepartmentRules } from '@/institution/departments/components/DepartmentRules'
import { Waiting } from '@/institution/departments/components/Waiting'
import { count, draftRules, readyRules, tryWork, useSendWork, useWork, useWorkPast, type Policy, type Tried, type Work } from '@/institution/departments/departments'
import { conditionWords } from '@/institution/client-tiers/lib/tiers'
import { dateTime } from '@/institution/bids/lib/bids'
import { useHours } from '@/institution/settings/lib/workCalendar'
import { useIsAdmin } from '@/shared/hooks/useMyAccess'
import { formatAmount } from '@/shared/lib/format'
import { useChoices } from './workflow'

const nameIn = (w: Pick<Work, 'departments'>, key: string) => w.departments.find((d) => d.key === key)?.name ?? 'A department that no longer takes requests'
const WHO = {
  holders: (on: boolean) => (on ? 'Whoever has a request or a stage can pass it to a colleague. Their head is told.' : 'Only checkers, heads and administrators pass work on.'),
  admins: (on: boolean) => (on ? 'Administrators see every request and deal.' : 'Administrators see only what their own departments get.'),
}

function Now({ w, hours }: { w: Work; hours: boolean }) {
  const r = w.policy.requests
  return (
    <div className="space-y-2 text-[14px] text-ink">
      {!r ? <p>Every new request is in one shared list. Everyone who opens Requests sees it.</p> : (
        <ol className="divide-y divide-line border-y border-line">
          {r.rules.map((x, i) => (
            <li key={i} className="py-2 sm:grid sm:grid-cols-[13rem_1fr] sm:gap-4"><span className="font-semibold">{i + 1}. {nameIn(w, x.department)}</span><span className="block text-ink/80">{x.when.map(conditionWords).join('; ')}</span></li>
          ))}
          <li className="py-2 sm:grid sm:grid-cols-[13rem_1fr] sm:gap-4"><span className="font-semibold">{nameIn(w, r.default)}</span><span className="block text-ink/80">{r.rules.length ? 'Everything else' : 'Every request'}</span></li>
        </ol>
      )}
      <ul className="list-disc pl-5 space-y-0.5 text-[13.5px]">
        {r && hours && <li>{r.hours ? 'The time to answer counts in your working hours.' : 'The time to answer counts day and night.'}</li>}
        <li>{WHO.holders(w.policy.holders)}</li><li>{WHO.admins(w.policy.admins)}</li>
      </ul>
    </div>
  )
}

function Trial({ t }: { t: Tried }) {
  if (!t.requests_checked) return <p className="text-[14px] text-muted">There were no requests in the last {t.days} days to try it on.</p>
  return (
    <div className="space-y-2 text-[14px] text-ink">
      <p>Of {count(t.requests_checked, 'request')} in the last {t.days} days: {t.departments.map((d) => `${d.name} ${d.count}`).join(', ')}.</p>
      <ul className="divide-y divide-line border-y border-line">{t.sample.map((s) => (
        <li key={s.request_id} className="py-2"><span className="font-semibold">{s.product_label}, {formatAmount(Number(s.amount), s.currency)}</span> goes to {s.department}
          <span className="block text-[13px] text-muted">{s.rule ? `Rule ${s.rule}: ${s.met.map(conditionWords).join('; ')}` : 'No rule fits'}</span></li>
      ))}</ul>
    </div>
  )
}

function Editor({ w, hours, onClose, onSent }: { w: Work; hours: boolean; onClose: () => void; onSent: (pending: boolean) => void }) {
  const was = w.policy.requests
  const [send, setSend] = useState(!!was)
  const [rules, setRules] = useState(() => draftRules(was?.rules ?? []))
  const [rest, setRest] = useState(was?.default ?? w.departments[0]?.key ?? '')
  const [clock, setClock] = useState(was?.hours ?? true)
  const [who, setWho] = useState({ holders: w.policy.holders, admins: w.policy.admins })
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const go = useSendWork()
  const trial = useMutation({ mutationFn: tryWork })
  const change = <T,>(set: (v: T) => void) => (v: T) => { set(v); setError(null); trial.reset(); go.reset() }
  /** The policy to send, or null with a sentence saying what to fix. */
  const ready = (): Policy | null => {
    if (!send) return { requests: null, ...who }
    const r = readyRules(rules, w.fields, (i) => `Rule ${i + 1}`)
    if (typeof r === 'string') { setError(r); return null }
    if (!rest) { setError('Choose the department that takes everything else.'); return null }
    return { requests: { rules: r, default: rest, hours: clock }, ...who }
  }
  const pick = (on: boolean, label: string, about: string) => (
    <label className="flex items-start gap-2.5 cursor-pointer"><input type="radio" name="requests" className="mt-1 accent-ficium" checked={send === on} onChange={() => change(setSend)(on)} />
      <span className="text-[14px] text-ink">{label}<span className="block text-[13px] text-muted">{about}</span></span></label>
  )
  const tick = (on: boolean, set: (on: boolean) => void, label: string) => (
    <label className="flex items-start gap-2.5 cursor-pointer text-[14px] text-ink"><input type="checkbox" className="mt-1 accent-ficium" checked={on} onChange={(e) => set(e.target.checked)} />{label}</label>
  )
  return (
    <div className="space-y-5">
      <div className="space-y-2.5">{pick(false, 'One shared list', 'Everyone who opens Requests sees every request.')}{pick(true, 'Send each one to a department', 'The first rule that fits decides.')}</div>
      {send && (
        <div className="space-y-4">
          <DepartmentRules rules={rules} fields={w.fields} departments={w.departments} onChange={change(setRules)} add={rules.length ? 'Add a rule' : 'Add the first rule'} most={60}
                           note={(i) => (trial.data?.requests_checked ? `Fits ${count(trial.data.rules[i] ?? 0, 'request')} of the last ${trial.data.days} days` : null)} />
          <FormField label={rules.length ? 'Everything else goes to' : 'Every request goes to'}>
            <select className={inputCls} aria-label="Everything else goes to" value={rest} onChange={(e) => change(setRest)(e.target.value)}>{w.departments.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}</select>
          </FormField>
          {hours && tick(clock, change(setClock), 'The time to answer counts only in your working hours')}
          <div className="space-y-3"><Btn size="sm" variant="secondary" loading={trial.isPending} onClick={() => { const p = ready(); if (p?.requests) trial.mutate(p.requests) }}>Try it on recent requests</Btn>
            {trial.isError && <InlineAlert variant="error">{trial.error.message}</InlineAlert>}{trial.data && <Trial t={trial.data} />}</div>
        </div>
      )}
      <div className="space-y-2 border-t border-line pt-4">
        {tick(who.holders, (holders) => change(setWho)({ ...who, holders }), 'Whoever has a request or a stage can pass it to a colleague')}
        {tick(who.admins, (admins) => change(setWho)({ ...who, admins }), 'Administrators see every request and deal')}
      </div>
      <FormField label="Why"><input className={inputCls} aria-label="Why" maxLength={500} placeholder="Optional. Whoever approves it reads this." value={reason} onChange={(e) => setReason(e.target.value)} /></FormField>
      {(error || go.isError) && <InlineAlert variant="error">{error ?? go.error?.message}</InlineAlert>}
      <div className="flex gap-2">
        <Btn size="sm" loading={go.isPending} onClick={() => { const policy = ready(); if (policy) go.mutate({ policy, reason: reason.trim() || null }, { onSuccess: (r) => onSent(r.pending) }) }}>Send for approval</Btn>
        <Btn size="sm" variant="ghost" onClick={onClose}>Cancel</Btn>
      </div>
    </div>
  )
}

function Past({ onClose }: { onClose: () => void }) {
  const { data, isLoading } = useWorkPast(true)
  return (
    <Modal open onClose={onClose} title="New requests: history" width="max-w-3xl">
      {isLoading ? <p className="text-[14px] text-muted">Loading…</p> : !data?.length ? <p className="text-[14px] text-muted">No changes yet.</p> : (
        <ol className="divide-y divide-line text-[14px]">{data.map((v) => (
          <li key={v.id} className="py-3"><p className="text-muted">{dateTime(v.at)}{v.asked_by && `, asked by ${v.asked_by}`}{v.approved_by && `, approved by ${v.approved_by}`}</p>
            {v.changes?.map((c, i) => <p key={i} className="mt-0.5 text-ink">{c.field}: {c.before ? `${c.before} → ${c.after ?? 'none'}` : c.after}</p>)}</li>
        ))}</ol>
      )}
    </Modal>
  )
}

export function NewRequests() {
  const isAdmin = useIsAdmin()
  const { gives_steps: addOn, departments } = useChoices()
  const hours = useHours() !== null
  const { data: w } = useWork(isAdmin && addOn)
  const [editing, setEditing] = useState(false)
  const [past, setPast] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  if (!isAdmin || departments.length === 0 || (addOn && !w)) return null
  return (
    <section aria-label="New requests" className={`mb-5 rounded-2xl border bg-white px-4 py-4 ${editing ? 'border-ficium/40' : 'border-border'}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div className="min-w-0 flex-1"><h2 className="text-[14px] font-semibold text-ink">New requests</h2><p className="text-[13.5px] text-muted">Who gets a client’s request, before anyone makes an offer.</p></div>
        {w && !editing && <div className="flex gap-2">{w.live && <Btn size="sm" variant="ghost" onClick={() => setPast(true)}>History</Btn>}{!w.pending && w.departments.length > 0 && <Btn size="sm" variant="secondary" onClick={() => { setDone(null); setEditing(true) }}>Change</Btn>}</div>}
      </div>
      {!w ? <p className="text-[14px] text-ink">Every new request is in one shared list. To send each one to a department by your own rules, and give stages of deals to departments, ask Ficium for Work sharing.</p> : (
        <div className="space-y-3">
          {done && !w.pending && <InlineAlert variant="success" onDismiss={() => setDone(null)}>{done}</InlineAlert>}
          {w.pending && <Waiting p={w.pending} />}
          {editing ? <Editor w={w} hours={hours} onClose={() => setEditing(false)} onSent={(pending) => { setEditing(false); setDone(pending ? 'Sent. It takes effect when a second person approves it.' : 'Done. New requests follow it from now on.') }} /> : <Now w={w} hours={hours} />}
          {!editing && w.departments.length === 0 && <InlineAlert variant="info">No department takes requests yet. In People and departments, let one open Requests and messages.</InlineAlert>}
          {!editing && w.used_by.length > 0 && <p className="text-[13px] text-muted">Rules that name departments: {w.used_by.map((u) => `${u.name} (${u.kind === 'approval' ? 'credit approval' : 'automatic offers'})`).join(', ')}.</p>}
        </div>
      )}
      {past && <Past onClose={() => setPast(false)} />}
    </section>
  )
}
