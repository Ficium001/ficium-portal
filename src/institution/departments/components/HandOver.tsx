/** Everything somebody has open goes to one colleague, or back to be shared out, at once. It says first what would move and what would stay. */
import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Btn, FormField, InlineAlert, inputCls } from '@/institution/components/primitives'
import { count, handOver, useCases, useHandOver, type Cases, type HandedOver } from '../departments'

const list = (xs: (string | false)[]) => { const on = xs.filter((x): x is string => !!x); return on.length > 1 ? `${on.slice(0, -1).join(', ')} and ${on[on.length - 1]}` : on[0] ?? '' }
export const openWords = (c: Pick<Cases, 'requests' | 'deals' | 'tasks'>) => list([c.requests > 0 && count(c.requests, 'request'), c.deals > 0 && count(c.deals, 'deal'), c.tasks > 0 && count(c.tasks, 'task')])
const moved = (r: HandedOver) => list([r.cases > 0 && count(r.cases, 'case'), r.tasks > 0 && count(r.tasks, 'task')])
const SHARE = '@share'

/** What stays where it is, and why. */
const Left = ({ r, who }: { r: HandedOver; who: string }) => (r.left.length === 0 ? null : (
  <div className="text-[13.5px] text-amber-900"><p className="font-semibold">Stays with {who}:</p><ul>{r.left.map((l) => <li key={l.why}>{l.count}: {l.why}</li>)}</ul></div>
))

export function HandOver({ id, me = false, onDone, onCancel }: { id: string; me?: boolean; onDone: () => void; onCancel: () => void }) {
  const { data: has } = useCases(id)
  const [to, setTo] = useState('')
  const [reason, setReason] = useState('')
  const go = useHandOver(id)
  const who = me ? 'you' : 'them'
  const target = (x: string) => (x === SHARE ? null : x)
  const look = useMutation({ mutationFn: (x: string) => handOver(id, { to: target(x), only_check: true }) })
  if (!has) return null
  if (go.isSuccess) return (
    <div className="space-y-2"><InlineAlert variant="success">{moved(go.data) || 'Nothing'} handed over.</InlineAlert><Left r={go.data} who={who} /><Btn size="sm" variant="secondary" onClick={onDone}>Close</Btn></div>
  )
  const nothing = look.data && look.data.cases + look.data.tasks === 0
  return (
    <div className="space-y-3">
      <FormField label={`Who takes over what is open with ${who}`} hint="Deadlines and history stay as they are. Clients don’t see it.">
        <select className={inputCls} aria-label="Who takes over" value={to} onChange={(e) => { go.reset(); setTo(e.target.value); look.mutate(e.target.value) }}>
          <option value="" disabled>Choose</option>
          {has.colleagues.map((c) => <option key={c.id} value={c.id} disabled={c.away}>{c.name}, {c.departments}{c.away ? ', away' : ''}</option>)}
          <option value={SHARE}>{me ? 'My departments share it out' : 'Their departments share it out'}</option>
        </select>
      </FormField>
      <FormField label="Why"><input className={inputCls} aria-label="Why" placeholder="Optional. They read it." maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} /></FormField>
      {look.isError && <InlineAlert variant="error">{look.error.message}</InlineAlert>}
      {look.data && <div className="space-y-1.5 text-[14px] text-ink"><p>{nothing ? 'None of it can go there.' : `${moved(look.data)} will move.`}</p><Left r={look.data} who={who} /></div>}
      {go.isError && <InlineAlert variant="error">{go.error.message}</InlineAlert>}
      <div className="flex gap-2">
        <Btn size="sm" loading={go.isPending} disabled={!look.data || !!nothing} onClick={() => go.mutate({ to: target(to), reason: reason.trim() || undefined })}>Hand over</Btn>
        <Btn size="sm" variant="ghost" onClick={onCancel}>Cancel</Btn>
      </div>
    </div>
  )
}
