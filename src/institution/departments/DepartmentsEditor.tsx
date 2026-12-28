/** Editing the departments. Nothing changes until a second person approves. */
import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Btn, FormField, InlineAlert, inputCls } from '@/institution/components/primitives'
import { swap } from '@/institution/client-tiers/components/Conditions'
import { PeoplePicker } from '@/institution/sections/components/PeoplePicker'
import { GIVE, REASSIGN, SEE, newDepartment, problem, useSendDepartments, type Department, type Give, type Policy, type SetUp } from './departments'

function Pick<T extends string>({ label, value, choices, onChange, hint, off }: {
  label: string; value: T; choices: Record<T, string>; onChange: (v: T) => void; hint?: string; off?: T[]
}) {
  return (
    <FormField label={label} hint={hint}>
      <select className={inputCls} aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {(Object.entries(choices) as [T, string][]).map(([k, words]) => <option key={k} value={k} disabled={off?.includes(k)}>{words}</option>)}
      </select>
    </FormField>
  )
}

function Card({ d, state, onChange, onRemove }: { d: Department; state: SetUp; onChange: (d: Department) => void; onRemove?: () => void }) {
  const set = (p: Partial<Department>) => onChange({ ...d, ...p })
  const size = new Set([...d.people, ...d.checkers, ...d.heads]).size
  const steps = state.used_by.filter((u) => u.key === d.key)
  const people = state.people.map((p) => ({ ...p, can: p.works }))
  const who = (label: string, on: 'heads' | 'people' | 'checkers', hint: string) => (
    <FormField label={label} hint={hint}><PeoplePicker label={label} cannot="can’t work on deals" people={people} on={d[on]} onChange={(next) => set({ [on]: next })} /></FormField>
  )
  return (
    <details className="rounded-xl border border-line bg-white" open={!d.name}>
      <summary className="cursor-pointer px-4 py-3 text-[14px]">
        <span className="font-bold text-ink">{d.name || 'New department'}</span>
        <span className="text-muted"> · {size} {size === 1 ? 'person' : 'people'} · {GIVE[d.give].toLowerCase()}</span>
      </summary>
      <div className="border-t border-line p-4 space-y-4">
        <div className="flex items-end gap-2 max-w-md">
          <div className="flex-1"><FormField label="Name"><input className={inputCls} aria-label="Department name" maxLength={40} value={d.name} onChange={(e) => set({ name: e.target.value })} /></FormField></div>
          {onRemove && <Btn size="sm" variant="ghost" icon={Trash2} disabled={steps.length > 0} onClick={onRemove}>Remove</Btn>}
        </div>
        {steps.length > 0 && <p className="text-[13.5px] text-muted">Does: {[...new Set(steps.map((s) => s.stage))].join(', ')}. To remove it, give these steps to another department first.</p>}
        {who('Heads', 'heads', 'They give out the work, can check it, and hear when a step is late.')}
        {who('People', 'people', 'They do the steps.')}
        {who('Checkers', 'checkers', 'They sign off steps that need two people. Nobody checks a step they worked on.')}
        <div className="max-w-md"><Pick label="How work is shared" value={d.give} choices={GIVE} onChange={(give: Give) => set({ give })} off={state.sharing ? [] : ['turn', 'least']}
          hint={state.sharing ? 'Someone who already worked on the deal keeps it.' : 'Sharing by itself is part of Sections and routing. Ask Ficium to add it.'} /></div>
      </div>
    </details>
  )
}

export function DepartmentsEditor({ state, start, onClose, onSent }: { state: SetUp; start: Policy; onClose: () => void; onSent: (pending: boolean) => void }) {
  const [p, setP] = useState(start)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const send = useSendDepartments(onSent)
  const set = (part: Partial<Policy>) => { setP({ ...p, ...part }); setError(null); send.reset() }
  const submit = () => {
    const said = problem(p, state.used_by)
    setError(said)
    if (!said) send.mutate({ policy: { ...p, departments: p.departments.map((d) => ({ ...d, name: d.name.trim() })) }, reason: reason.trim() || null })
  }
  return (
    <div className="space-y-8">
      <section aria-label="Departments" className="space-y-3">
        <h3 className="text-[15px] font-bold text-ink">1. Your departments and who is in them</h3>
        {p.departments.map((d, i) => (
          <Card key={d.key} d={d} state={state} onChange={(x) => set({ departments: swap(p.departments, i, x) })}
                onRemove={p.departments.length > 1 ? () => set({ departments: p.departments.filter((x) => x.key !== d.key) }) : undefined} />
        ))}
        {p.departments.length < 30 && <Btn size="sm" variant="secondary" icon={Plus} onClick={() => set({ departments: [...p.departments, newDepartment(p.departments)] })}>Add department</Btn>}
      </section>
      <section aria-label="Rules" className="space-y-3">
        <h3 className="text-[15px] font-bold text-ink">2. For every department</h3>
        <div className="grid sm:grid-cols-2 gap-4 max-w-3xl">
          <Pick label="Who can give a step to someone else" value={p.reassign} choices={REASSIGN} onChange={(reassign) => set({ reassign })} />
          <Pick label="Who sees a deal" value={p.see} choices={SEE} onChange={(see) => set({ see })} hint="Administrators always do." />
        </div>
      </section>
      <section aria-label="Send" className="space-y-3">
        <h3 className="text-[15px] font-bold text-ink">3. Send for approval</h3>
        <div className="max-w-xl"><FormField label="Reason" hint="The person who approves reads it."><input className={inputCls} aria-label="Reason" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} /></FormField></div>
        {(error || send.isError) && <InlineAlert variant="error">{error ?? send.error?.message}</InlineAlert>}
        <div className="flex gap-2"><Btn loading={send.isPending} onClick={submit}>Send for approval</Btn><Btn variant="ghost" onClick={onClose}>Cancel</Btn></div>
      </section>
    </div>
  )
}
