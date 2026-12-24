/** One document of a draft workflow. Saving it changes the draft only. */
import { useState, type FormEvent } from 'react'
import { Btn, FormField, Modal, inputCls } from '@/institution/components/primitives'
import { DOCUMENT_TYPE_LABEL, type DocumentType, type ProvidedBy } from '@/institution/checklist/types'
import type { WorkflowDocument } from './workflow'

const NEW: WorkflowDocument = {
  id: null, name: '', description: null, provided_by: 'borrower', mandatory: true, document_type: null, max_age_days: null,
}

export function DocumentModal({ document, onSave, onClose }: {
  document: WorkflowDocument | null; onSave: (d: WorkflowDocument) => void; onClose: () => void
}) {
  const [d, setD] = useState<WorkflowDocument>(document ?? NEW)
  const set = (part: Partial<WorkflowDocument>) => setD((was) => ({ ...was, ...part }))
  const [age, setAge] = useState(d.max_age_days == null ? '' : String(d.max_age_days))
  const ageOk = age.trim() === '' || (/^\d+$/.test(age.trim()) && +age >= 1 && +age <= 3650)
  const ok = d.name.trim() !== '' && ageOk

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (ok) onSave({ ...d, name: d.name.trim(), description: d.description?.trim() || null, max_age_days: age.trim() === '' ? null : +age })
  }
  return (
    <Modal open title={document ? 'Edit document' : 'Add document'} onClose={onClose}>
      <form className="space-y-4" onSubmit={submit}>
        <FormField label="Document" required>
          <input className={inputCls} value={d.name} maxLength={120} aria-label="Document" placeholder="e.g. Proof of income" onChange={(e) => set({ name: e.target.value })} />
        </FormField>
        <FormField label="What exactly is needed">
          <input className={inputCls} value={d.description ?? ''} maxLength={500} aria-label="What exactly is needed" onChange={(e) => set({ description: e.target.value })} />
        </FormField>
        <FormField label="Who provides it">
          <select className={inputCls} value={d.provided_by} aria-label="Who provides it" onChange={(e) => set({ provided_by: e.target.value as ProvidedBy })}>
            <option value="borrower">The client</option><option value="bank">The bank</option><option value="third_party">A third party</option>
          </select>
        </FormField>
        <div className="grid sm:grid-cols-2 gap-3">
          <FormField label="Type" hint="Lets a client reuse a copy they already gave Ficium.">
            <select className={inputCls} value={d.document_type ?? ''} aria-label="Type" onChange={(e) => set({ document_type: (e.target.value || null) as DocumentType | null })}>
              <option value="">Always a new upload</option>
              {(Object.keys(DOCUMENT_TYPE_LABEL) as DocumentType[]).map((k) => <option key={k} value={k}>{DOCUMENT_TYPE_LABEL[k]}</option>)}
            </select>
          </FormField>
          <FormField label="No older than (days)" hint="Blank: any age.">
            <input className={inputCls} inputMode="numeric" value={age} aria-label="No older than (days)" aria-invalid={!ageOk} onChange={(e) => setAge(e.target.value)} />
          </FormField>
        </div>
        <label className="flex items-start gap-2.5 cursor-pointer text-[13px] text-ink">
          <input type="checkbox" className="mt-0.5 accent-ficium" checked={d.mandatory} onChange={(e) => set({ mandatory: e.target.checked })} />
          <span>Required: its stage waits until it is verified or waived</span>
        </label>
        <div className="flex justify-end gap-2 pt-1">
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
          <Btn type="submit" disabled={!ok}>{document ? 'Done' : 'Add document'}</Btn>
        </div>
      </form>
    </Modal>
  )
}
