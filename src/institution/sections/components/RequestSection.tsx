/** Where a request is inside the bank: the section, who has it, by when, its history, and what I can do about it. */
import { useState } from 'react'
import { Btn, InlineAlert, inputCls } from '@/institution/components/primitives'
import { conditionWords } from '@/institution/client-tiers/lib/tiers'
import { small } from '@/institution/client-tiers/components/Conditions'
import { dateTime } from '@/institution/bids/lib/bids'
import { useRequestSection, useStep, type Step } from '../hooks'
import { stepWords } from '../lib/sections'

export function RequestSection({ requestId, onGone }: { requestId: string; onGone?: () => void }) {
  const { data } = useRequestSection(requestId)
  const step = useStep(requestId)
  const [open, setOpen] = useState<'give' | 'move' | null>(null)
  const [to, setTo] = useState('')
  const [reason, setReason] = useState('')
  const s = data?.section
  if (!s) return null
  const go = (b: Step) => step.mutate(b, { onSuccess: () => { setOpen(null); setTo(''); setReason(''); if (b.what === 'move') onGone?.() } })
  const choose = (what: 'give' | 'move') => { setTo(''); step.reset(); setOpen(open === what ? null : what) }
  return (
    <section aria-label="Section" className="rounded-xl border border-line bg-white px-4 py-3 text-[14px] space-y-2">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-semibold text-ink">{s.name}</span>
        <span className="text-ink/80">{s.mine ? 'You have it' : s.owner ? `${s.owner} has it` : 'Nobody has it yet'}</span>
        {s.due_at && <span className={s.late ? 'font-semibold text-red-700' : 'text-muted'}>{s.late ? `Late: answer was due ${dateTime(s.due_at)}` : `Answer by ${dateTime(s.due_at)}`}</span>}
      </div>
      <div className="flex flex-wrap gap-2">
        {s.can_take && <Btn size="sm" loading={step.isPending} onClick={() => go({ what: 'take' })}>Take it</Btn>}
        {s.can_give && <Btn size="sm" variant="secondary" aria-expanded={open === 'give'} onClick={() => choose('give')}>Give to someone</Btn>}
        {s.can_move && <Btn size="sm" variant="secondary" aria-expanded={open === 'move'} onClick={() => choose('move')}>Move to another section</Btn>}
        {s.can_put_back && <Btn size="sm" variant="ghost" disabled={step.isPending} onClick={() => go({ what: 'put_back' })}>{s.mine ? 'I can’t take this one' : 'Take it back'}</Btn>}
      </div>
      {open && (
        <div className="flex flex-wrap items-center gap-2">
          <select className={small} aria-label={open === 'give' ? 'Person' : 'Section'} value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="" disabled>{open === 'give' ? 'Choose a person' : 'Choose a section'}</option>
            {open === 'give' ? data.people.filter((p) => p.id !== s.owner_id).map((p) => <option key={p.id} value={p.id} disabled={!p.can}>{p.name}, {p.waiting} waiting{p.away ? ', away' : p.can ? '' : ', can’t price this'}</option>)
              : data.sections.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}
          </select>
          <input className={`${inputCls} flex-1 min-w-48`} aria-label="Reason" maxLength={300} placeholder={open === 'move' ? 'Why? They read it' : 'Why (optional)'} value={reason} onChange={(e) => setReason(e.target.value)} />
          <Btn size="sm" loading={step.isPending} disabled={!to || (open === 'move' && !reason.trim())}
               onClick={() => go({ what: open, reason: reason.trim() || undefined, ...(open === 'give' ? { member_id: to } : { section: to }) })}>{open === 'give' ? 'Give' : 'Move'}</Btn>
        </div>
      )}
      {step.isError && <InlineAlert variant="error">{step.error.message}</InlineAlert>}
      <details className="text-[13.5px]">
        <summary className="cursor-pointer text-muted">Why here, and its history</summary>
        <p className="mt-1.5 text-ink/80">{s.rule ? `Rule ${s.rule}: ${(s.met ?? []).map(conditionWords).join('; ')}.` : s.rule === null && s.met ? 'No rule fits, so it went to the section that takes the rest.' : 'It was moved here.'}</p>
        <ol className="mt-1.5 space-y-1">{data.history.map((h, i) => <li key={i}><span className="text-muted">{dateTime(h.at)}</span> {stepWords(h)}</li>)}</ol>
      </details>
    </section>
  )
}
