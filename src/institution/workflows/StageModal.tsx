/** One stage of a draft workflow. Saving it changes the draft only. */
import { useState, type FormEvent } from 'react'
import { Btn, FormField, Modal, inputCls } from '@/institution/components/primitives'
import type { StageKey } from '@/institution/pipeline/types/pipeline'
import type { WorkflowStage } from './workflow'

const KINDS: Record<StageKey, string> = {
  credit_docs: 'Documents', board_approval: 'Credit decision', offer_letter: 'Offer letter',
  legal_review: 'Legal and security', disbursement: 'Payout', custom: 'Something else',
}
const NEW: WorkflowStage = {
  id: null, stage_key: 'custom', label: '', description: null, sla_hours: 48, requires_maker_checker: false,
  approval_route: false, decision_source: 'external', borrower_label: null, borrower_visible: true, documents: [],
}

export function StageModal({ stage, onSave, onClose }: {
  stage: WorkflowStage | null; onSave: (s: WorkflowStage) => void; onClose: () => void
}) {
  const [s, setS] = useState<WorkflowStage>(stage ?? NEW)
  const set = (part: Partial<WorkflowStage>) => setS((was) => ({ ...was, ...part }))
  const [inDays, setInDays] = useState(s.sla_hours % 24 === 0)
  const [time, setTime] = useState(String(inDays ? s.sla_hours / 24 : s.sla_hours))
  const hours = /^\d+$/.test(time.trim()) ? Number(time) * (inDays ? 24 : 1) : 0
  const ok = s.label.trim() !== '' && hours >= 1 && hours <= 8760

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (ok) onSave({ ...s, label: s.label.trim(), sla_hours: hours, description: s.description?.trim() || null, borrower_label: s.borrower_label?.trim() || null })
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
          <FormField label="Time allowed" hint="From when the stage starts. Up to a year.">
            <div className="flex gap-2">
              <input className={inputCls} inputMode="numeric" value={time} aria-label="Time allowed" aria-invalid={hours < 1 || hours > 8760} onChange={(e) => setTime(e.target.value)} />
              <select className={`${inputCls} !w-auto`} value={inDays ? 'd' : 'h'} aria-label="Unit" onChange={(e) => setInDays(e.target.value === 'd')}>
                <option value="d">days</option><option value="h">hours</option>
              </select>
            </div>
          </FormField>
        </div>
        <FormField label="What the officer does" hint="Shown on the deal at this stage.">
          <textarea className={`${inputCls} resize-none`} rows={2} maxLength={500} aria-label="What the officer does" value={s.description ?? ''} onChange={(e) => set({ description: e.target.value })} />
        </FormField>

        <fieldset className="space-y-2.5">
          <legend className="text-[13px] font-semibold text-ink mb-1.5">Who finishes it</legend>
          <Choice name="who" on={!s.approval_route && !s.requires_maker_checker} pick={() => set({ approval_route: false, requires_maker_checker: false })}
                  title="One person" about="Whoever works on the deal marks it complete." />
          <Choice name="who" on={!s.approval_route && s.requires_maker_checker} pick={() => set({ approval_route: false, requires_maker_checker: true })}
                  title="Two people" about="One sends it, someone else signs it off." />
          <Choice name="who" on={s.approval_route && s.decision_source === 'external'} pick={() => set({ approval_route: true, decision_source: 'external' })}
                  title="Credit decision, made in your credit system" about="Your system posts it, or a credit officer records it. A decline closes the deal." />
          <Choice name="who" on={s.approval_route && s.decision_source === 'internal'} pick={() => set({ approval_route: true, decision_source: 'internal' })}
                  title="Credit decision, made here" about="Goes to your approvers or a committee by your credit approval rules." />
        </fieldset>

        <label className="flex items-start gap-2.5 cursor-pointer text-[13px] text-ink">
          <input type="checkbox" className="mt-0.5 accent-ficium" checked={s.borrower_visible} onChange={(e) => set({ borrower_visible: e.target.checked })} />
          <span>Show this stage in the client&apos;s app</span>
        </label>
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

function Choice({ name, on, pick, title, about }: { name: string; on: boolean; pick: () => void; title: string; about: string }) {
  return (
    <label className="flex items-start gap-2.5 cursor-pointer">
      <input type="radio" name={name} checked={on} onChange={pick} className="mt-0.5 accent-ficium" />
      <span className="text-[13px]"><span className="block text-ink">{title}</span><span className="block text-muted">{about}</span></span>
    </label>
  )
}
