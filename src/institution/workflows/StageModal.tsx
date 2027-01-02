/** One stage of a draft workflow. Saving it changes the draft only. */
import { useState, type FormEvent, type ReactNode } from 'react'
import { Plus } from 'lucide-react'
import { Btn, FormField, InlineAlert, Modal, inputCls } from '@/institution/components/primitives'
import type { StageKey } from '@/institution/pipeline/types/pipeline'
import { ConditionRow, swap } from '@/institution/client-tiers/components/Conditions'
import { condDraft, condFrom, newCond, type Condition, type DraftCond } from '@/institution/client-tiers/lib/tiers'
import { DepartmentRules } from '@/institution/departments/components/DepartmentRules'
import { draftRules, readyRules } from '@/institution/departments/departments'
import { hoursWords, useHours } from '@/institution/settings/lib/workCalendar'
import { OFFERER, departmentName, useChoices, type WorkflowStage } from './workflow'

const KINDS: Record<StageKey, string> = {
  credit_docs: 'Documents', board_approval: 'Credit decision', offer_letter: 'Offer letter',
  legal_review: 'Legal and security', disbursement: 'Payout', custom: 'Something else',
}
const NEW: WorkflowStage = {
  id: null, stage_key: 'custom', label: '', description: null, sla_hours: 48, requires_maker_checker: false,
  approval_route: false, decision_source: 'external', borrower_label: null, borrower_visible: true, documents: [],
  department: null, department_rules: null, alongside: false, only_when: null,
}

export function StageModal({ stage, first, onSave, onClose }: {
  stage: WorkflowStage | null; first: boolean; onSave: (s: WorkflowStage) => void; onClose: () => void
}) {
  const [s, setS] = useState<WorkflowStage>(stage ?? NEW)
  const set = (part: Partial<WorkflowStage>) => setS((was) => ({ ...was, ...part }))
  const [inDays, setInDays] = useState(s.sla_hours % 24 === 0)
  const [time, setTime] = useState(String(inDays ? s.sla_hours / 24 : s.sla_hours))
  const hours = /^\d+$/.test(time.trim()) ? Number(time) * (inDays ? 24 : 1) : 0
  const choices = useChoices()
  const open = useHours()
  const [rules, setRules] = useState(() => draftRules(s.department_rules ?? []))
  const named = [s.department, ...rules.map((r) => r.department)].filter((k): k is string => !!k)
  const able = [...choices.departments.filter((d) => d.deals), { key: OFFERER, name: departmentName(OFFERER, choices) }]
  const [when, setWhen] = useState<DraftCond[]>(() => (s.only_when ?? []).map(condDraft))
  const [error, setError] = useState<string | null>(null)
  const ok = s.label.trim() !== '' && hours >= 1 && hours <= 8760

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!ok) return
    const only: Condition[] = []
    for (const c of s.approval_route ? [] : when) {
      const x = condFrom(c, choices.fields, 'Only when')
      if (typeof x === 'string') { setError(x); return }
      only.push(x)
    }
    const other = s.department ? readyRules(rules, choices.fields, (i) => `Exception ${i + 1}`) : []
    if (typeof other === 'string') { setError(other); return }
    onSave({ ...s, department_rules: other.length ? other : null, only_when: only.length ? only : null, alongside: s.alongside && !first, label: s.label.trim(), sla_hours: hours, description: s.description?.trim() || null, borrower_label: s.borrower_label?.trim() || null })
  }
  return (
    <Modal open title={stage ? 'Edit stage' : 'Add stage'} onClose={onClose}>
      <form className="space-y-4" onSubmit={submit}>
        <FormField label="Stage name" required>
          <input className={inputCls} value={s.label} maxLength={120} aria-label="Stage name" placeholder="e.g. Site visit" onChange={(e) => set({ label: e.target.value })} />
        </FormField>
        <div className="grid sm:grid-cols-2 gap-3">
          <FormField label="Kind of stage">
            <select className={inputCls} value={s.stage_key} aria-label="Kind of stage" onChange={(e) => set({ stage_key: e.target.value as StageKey })}>
              {(Object.keys(KINDS) as StageKey[]).map((k) => <option key={k} value={k}>{KINDS[k]}</option>)}
            </select>
          </FormField>
          <FormField label="Time allowed" hint={open ? `From when the stage starts, in your working hours: ${hoursWords(open)}.` : 'From when the stage starts, day and night. Up to a year.'}>
            <div className="flex gap-2">
              <input className={inputCls} inputMode="numeric" value={time} aria-label="Time allowed" aria-invalid={hours < 1 || hours > 8760} onChange={(e) => setTime(e.target.value)} />
              <select className={`${inputCls} !w-auto`} value={inDays ? 'd' : 'h'} aria-label="Unit" onChange={(e) => setInDays(e.target.value === 'd')}>
                <option value="d">days</option><option value="h">hours</option>
              </select>
            </div>
          </FormField>
        </div>
        {choices.gives_steps && able.length > 1 || named.length > 0 ? (
          <div className="space-y-3">
            <FormField label="Department" hint={s.department ? 'It gives the stage to one person, and only they do it.' : undefined}>
              <select className={inputCls} value={s.department ?? ''} aria-label="Department" onChange={(e) => { set({ department: e.target.value || null }); if (!e.target.value) setRules([]) }}>
                <option value="">Anyone who works on deals</option>
                {able.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}
                {s.department && !able.some((d) => d.key === s.department) && <option value={s.department}>{departmentName(s.department, choices)}</option>}
              </select>
            </FormField>
            {s.department && choices.fields.length > 0 && (
              <div className="space-y-2">
                {rules.length > 0 && <p className="text-[13px] text-muted">Another department does it in these cases. The first that fits wins.</p>}
                <DepartmentRules rules={rules} fields={choices.fields} departments={able} onChange={(next) => { setError(null); setRules(next) }} add="Another department in some cases" most={10} />
              </div>
            )}
          </div>
        ) : <p className="text-[13px] text-muted">Anyone who works on deals does it. {choices.gives_steps ? 'To give stages to Sales, Legal or Credit risk, add those departments in People and departments and let them open Deals.' : 'Giving stages to departments, each with its own people and checkers, is part of Work sharing. Ask Ficium.'}</p>}
        <FormField label="What the officer does" hint="Shown on the deal at this stage.">
          <textarea className={`${inputCls} resize-none`} rows={2} maxLength={500} aria-label="What the officer does" value={s.description ?? ''} onChange={(e) => set({ description: e.target.value })} />
        </FormField>

        <fieldset className="min-w-0 space-y-2.5">
          <legend className="text-[13px] font-semibold text-ink mb-1.5">Who finishes it</legend>
          <Choice name="who" on={!s.approval_route && !s.requires_maker_checker} pick={() => set({ approval_route: false, requires_maker_checker: false })}
                  title="One person" about={s.department ? 'The person who has it marks it complete.' : 'Whoever works on the deal marks it complete.'} />
          <Choice name="who" on={!s.approval_route && s.requires_maker_checker} pick={() => set({ approval_route: false, requires_maker_checker: true })}
                  title="Two people" about={s.department ? 'One does it, a checker or head of the department signs it off.' : 'One sends it, someone else signs it off.'} />
          <Choice name="who" on={s.approval_route && s.decision_source === 'external'} pick={() => set({ approval_route: true, decision_source: 'external' })}
                  title="Credit decision, made in your credit system" about="Your system posts it, or a credit officer records it. A decline closes the deal." />
          <Choice name="who" on={s.approval_route && s.decision_source === 'internal'} pick={() => set({ approval_route: true, decision_source: 'internal' })}
                  title="Credit decision, made here" about="Goes to your approvers or a committee, by amount and risk, as your credit approval rules say." />
        </fieldset>

        <fieldset className="min-w-0 space-y-2.5">
          <legend className="text-[13px] font-semibold text-ink mb-1.5">When it runs</legend>
          {!first && <Tick on={s.alongside} onChange={(alongside) => set({ alongside })}>At the same time as the stage before it</Tick>}
          {!s.approval_route && <Tick on={when.length > 0} onChange={(on) => { setError(null); setWhen(on && choices.fields.length ? [newCond(choices.fields.find((f) => f.field === 'amount') ?? choices.fields[0]!)] : []) }}>Only for some deals</Tick>}
          {!s.approval_route && when.length > 0 && (
            <div className="sm:pl-6 space-y-2">
              <p className="text-[13px] text-muted">Skipped unless all of this is true. If something isn&apos;t known, the stage is done.</p>
              {when.map((c, i) => <ConditionRow key={i} c={c} fields={choices.fields} onChange={(x) => setWhen(swap(when, i, x))} onRemove={() => setWhen(when.filter((_, j) => j !== i))} />)}
              {when.length < 12 && <Btn size="sm" variant="ghost" icon={Plus} onClick={() => setWhen([...when, newCond(choices.fields[0]!)])}>Add condition</Btn>}
            </div>
          )}
          {error && <InlineAlert variant="error">{error}</InlineAlert>}
        </fieldset>

        <Tick on={s.borrower_visible} onChange={(borrower_visible) => set({ borrower_visible })}>Show this stage in the client&apos;s app</Tick>
        {s.borrower_visible && (
          <FormField label="What the client reads" hint="Blank uses the stage name.">
            <input className={inputCls} value={s.borrower_label ?? ''} maxLength={120} aria-label="What the client reads" placeholder={s.label || 'e.g. Property checks'} onChange={(e) => set({ borrower_label: e.target.value })} />
          </FormField>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
          <Btn type="submit" disabled={!ok}>{stage ? 'Done' : 'Add stage'}</Btn>
        </div>
      </form>
    </Modal>
  )
}

function Tick({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex items-start gap-2.5 cursor-pointer text-[13px] text-ink">
      <input type="checkbox" className="mt-0.5 accent-ficium" checked={on} onChange={(e) => onChange(e.target.checked)} /><span>{children}</span>
    </label>
  )
}

function Choice({ name, on, pick, title, about }: { name: string; on: boolean; pick: () => void; title: string; about: string }) {
  return (
    <label className="flex items-start gap-2.5 cursor-pointer">
      <input type="radio" name={name} checked={on} onChange={pick} className="mt-0.5 accent-ficium" />
      <span className="text-[13px]"><span className="block text-ink">{title}</span><span className="block text-muted">{about}</span></span>
    </label>
  )
}
