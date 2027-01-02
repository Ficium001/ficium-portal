/** Who has a step of a deal, and what the reader may do about it: take it, give it, move it, put it back, send the deal back. */
import { useState } from 'react'
import { Undo2 } from 'lucide-react'
import { Btn, FormField, InlineAlert, Modal, inputCls } from '@/institution/components/primitives'
import { small } from '@/institution/client-tiers/components/Conditions'
import type { PipelineDetail, StageInstance } from '../types/pipeline'
import { useSendBack, useStageOwner, useStagePeople } from '../hooks/usePipeline'
import { canGoBackTo, doneAgain } from '../lib/steps'

export function StageOwner({ stage: s, pipelineId }: { stage: StageInstance; pipelineId: string }) {
  const [open, setOpen] = useState<'give' | 'move' | null>(null)
  const [to, setTo] = useState('')
  const [reason, setReason] = useState('')
  const act = useStageOwner(pipelineId, s.id)
  const { data, isLoading } = useStagePeople(pipelineId, s.id, open !== null)
  const w = s.work
  if (!w.department_key) return null    // no department: anyone who works on deals does it
  const choose = (what: 'give' | 'move') => { act.reset(); setTo(''); setOpen(open === what ? null : what) }
  const go = (b: Parameters<typeof act.mutate>[0]) => act.mutate(b, { onSuccess: () => { setOpen(null); setTo(''); setReason('') } })
  return (
    <div className="space-y-2 text-[13.5px]">
      <p className="text-ink"><span className="text-muted">{w.department}: </span>{s.status === 'awaiting_approval' ? (w.mine ? 'you did it' : w.owner ? `${w.owner} did it` : 'done by your own system')
        : w.mine ? 'you have it' : w.owner ? `${w.owner} has it` : 'nobody has it yet'}</p>
      {(w.can_take || w.can_give || w.can_put_back || w.can_move) && (
        <div className="flex flex-wrap gap-2">
          {w.can_take && <Btn size="sm" loading={act.isPending} onClick={() => go({ what: 'take' })}>Take it</Btn>}
          {w.can_give && <Btn size="sm" variant="secondary" onClick={() => choose('give')}>{w.mine ? 'Pass it to a colleague' : w.owner ? 'Give to someone else' : 'Give to someone'}</Btn>}
          {w.can_move && <Btn size="sm" variant="secondary" onClick={() => choose('move')}>Move to another department</Btn>}
          {w.can_put_back && <Btn size="sm" variant="ghost" disabled={act.isPending} onClick={() => go({ what: 'put_back' })}>{w.mine ? 'I can’t do this one' : 'Take it off them'}</Btn>}
        </div>
      )}
      {open && (
        <div className="flex flex-wrap items-center gap-2">
          <select className={small} aria-label={open === 'give' ? 'Person' : 'Department'} value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="" disabled>{isLoading ? 'Loading…' : open === 'give' ? 'Choose a person' : 'Choose a department'}</option>
            {open === 'give' ? data?.people.filter((p) => !p.has_it).map((p) => <option key={p.id} value={p.id} disabled={p.away || !p.can}>{p.name}, {p.waiting} waiting{p.away ? ', away' : p.can ? '' : ', can’t work on this deal'}</option>)
              : data?.departments.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}
          </select>
          <input className={`${inputCls} flex-1 min-w-44`} aria-label="Why" maxLength={300} placeholder={open === 'move' ? 'Why? They read it' : 'Why (optional)'} value={reason} onChange={(e) => setReason(e.target.value)} />
          <Btn size="sm" loading={act.isPending} disabled={!to || (open === 'move' && !reason.trim())}
               onClick={() => go({ what: open, reason: reason.trim() || undefined, ...(open === 'give' ? { member_id: to } : { department: to }) })}>{open === 'give' ? 'Give' : 'Move'}</Btn>
        </div>
      )}
      {act.isError && <InlineAlert variant="error">{act.error.message}</InlineAlert>}
    </div>
  )
}

export function SendBack({ stage: s, deal }: { stage: StageInstance; deal: PipelineDetail }) {
  const checking = s.status === 'awaiting_approval'
  const earlier = canGoBackTo(deal, s)
  const [open, setOpen] = useState(false)
  const [to, setTo] = useState('')
  const [reason, setReason] = useState('')
  const [everything, setEverything] = useState(false)
  const back = useSendBack(deal.id, s.id)
  if (!s.work.can_send_back || (!checking && earlier.length === 0)) return null
  const target = earlier.find((x) => x.id === to)
  const again = target ? doneAgain(deal, target, everything) : []
  const credit = target?.approval_route || again.some((x) => x.approval_route)
  const more = target ? doneAgain(deal, target, true).length > doneAgain(deal, target, false).length : false
  const ready = reason.trim().length >= 3 && (checking || to !== '')
  return (
    <>
      <Btn size="sm" variant="ghost" icon={Undo2} onClick={() => { back.reset(); setOpen(true) }}>Send back</Btn>
      {open && (
        <Modal open onClose={() => setOpen(false)} title="Send back">
          <div className="space-y-4">
            <FormField label="To">
              <select className={inputCls} aria-label="To" value={to} onChange={(e) => setTo(e.target.value)}>
                {checking ? <option value="">{s.work.owner ?? 'Whoever did it'}, to correct “{s.label}”</option> : <option value="" disabled>Choose a step</option>}
                {earlier.map((x) => <option key={x.id} value={x.id}>{x.label}{x.department ? `, ${x.department}` : ''}</option>)}
              </select>
            </FormField>
            <FormField label="Why" required hint="They read it."><textarea className={`${inputCls} resize-none`} rows={3} maxLength={500} aria-label="Why" value={reason} onChange={(e) => setReason(e.target.value)} /></FormField>
            {(more || everything) && target && (
              <label className="flex items-center gap-2 text-[14px] text-ink"><input type="checkbox" className="w-4 h-4 accent-ficium" checked={everything} onChange={(e) => setEverything(e.target.checked)} />Do every step after it again</label>
            )}
            {target && (again.length > 0 || credit
              ? <InlineAlert variant="warning">{again.length > 0 && `Done again after it: ${again.map((x) => x.label).join(', ')}. `}{credit && 'Credit has to decide again, and its last decision no longer counts.'}</InlineAlert>
              : <p className="text-[13.5px] text-muted">The other finished steps stay done. The deal then comes back here.</p>)}
            {back.isError && <InlineAlert variant="error">{back.error.message}</InlineAlert>}
            <div className="flex gap-2">
              <Btn loading={back.isPending} disabled={!ready} onClick={() => back.mutate({ to: to || null, reason: reason.trim(), redo_all: everything }, { onSuccess: () => setOpen(false) })}>Send back</Btn>
              <Btn variant="ghost" onClick={() => setOpen(false)}>Cancel</Btn>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
