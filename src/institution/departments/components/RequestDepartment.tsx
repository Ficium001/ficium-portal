/** Where a request is inside the bank: the department, who has it, by when, its history, and what I can do about it. */
import { useState } from 'react'
import { Btn, InlineAlert, inputCls } from '@/institution/components/primitives'
import { conditionWords } from '@/institution/client-tiers/lib/tiers'
import { small } from '@/institution/client-tiers/components/Conditions'
import { dateTime } from '@/institution/bids/lib/bids'
import { happened, useActOn, useRequestDepartment, type Act } from '../departments'

export function RequestDepartment({ requestId, onGone }: { requestId: string; /** Moved to another department: it may be out of my sight now. */ onGone?: () => void }) {
  const { data } = useRequestDepartment(requestId)
  const act = useActOn(requestId)
  const [open, setOpen] = useState<'give' | 'move' | null>(null)
  const [to, setTo] = useState('')
  const [reason, setReason] = useState('')
  const d = data?.department
  if (!d) return null
  const go = (b: Act) => act.mutate(b, { onSuccess: () => { setOpen(null); setTo(''); setReason(''); if (b.what === 'move') onGone?.() } })
  const choose = (what: 'give' | 'move') => { setTo(''); act.reset(); setOpen(open === what ? null : what) }
  return (
    <section aria-label="Department" className="rounded-xl border border-line bg-white px-4 py-3 text-[14px] space-y-2">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-semibold text-ink">{d.name}</span>
        <span className="text-ink/80">{d.mine ? 'You have it' : d.owner ? `${d.owner} has it` : 'Nobody has it yet'}</span>
        {d.due_at && <span className={d.late ? 'font-semibold text-red-700' : 'text-muted'}>{d.late ? `Late: answer was due ${dateTime(d.due_at)}` : `Answer by ${dateTime(d.due_at)}`}</span>}
      </div>
      {(d.can_take || d.can_give || d.can_move || d.can_put_back) && (
        <div className="flex flex-wrap gap-2">
          {d.can_take && <Btn size="sm" loading={act.isPending} onClick={() => go({ what: 'take' })}>Take it</Btn>}
          {d.can_give && <Btn size="sm" variant="secondary" onClick={() => choose('give')}>{d.mine ? 'Pass it to a colleague' : 'Give to someone'}</Btn>}
          {d.can_move && <Btn size="sm" variant="secondary" onClick={() => choose('move')}>Move to another department</Btn>}
          {d.can_put_back && <Btn size="sm" variant="ghost" disabled={act.isPending} onClick={() => go({ what: 'put_back' })}>{d.mine ? 'I can’t take this one' : 'Take it off them'}</Btn>}
        </div>
      )}
      {open && (
        <div className="flex flex-wrap items-center gap-2">
          <select className={small} aria-label={open === 'give' ? 'Person' : 'Department'} value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="" disabled>{open === 'give' ? 'Choose a person' : 'Choose a department'}</option>
            {open === 'give' ? data.people.filter((p) => p.id !== d.owner_id).map((p) => <option key={p.id} value={p.id} disabled={!p.can}>{p.name}, {p.waiting} waiting{p.away ? ', away' : p.can ? '' : ', can’t price this'}</option>)
              : data.departments.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}
          </select>
          <input className={`${inputCls} flex-1 min-w-48`} aria-label="Why" maxLength={300} placeholder={open === 'move' ? 'Why? They read it' : 'Why (optional)'} value={reason} onChange={(e) => setReason(e.target.value)} />
          <Btn size="sm" loading={act.isPending} disabled={!to || (open === 'move' && !reason.trim())}
               onClick={() => go({ what: open, reason: reason.trim() || undefined, ...(open === 'give' ? { member_id: to } : { department: to }) })}>{open === 'give' ? 'Give' : 'Move'}</Btn>
        </div>
      )}
      {act.isError && <InlineAlert variant="error">{act.error.message}</InlineAlert>}
      <details className="text-[13.5px]">
        <summary className="cursor-pointer text-muted">Why here, and its history</summary>
        <p className="mt-1.5 text-ink/80">{d.rule ? `Rule ${d.rule}: ${(d.met ?? []).map(conditionWords).join('; ')}.` : d.rule === null && d.met ? 'No rule fits, so it went to the department that takes the rest.' : 'It was moved here.'}</p>
        <ol className="mt-1.5 space-y-1">{data.history.map((h, i) => <li key={i}><span className="text-muted">{dateTime(h.at)}</span> {happened(h)}</li>)}</ol>
      </details>
    </section>
  )
}
