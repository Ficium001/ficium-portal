/** The stages of a workflow in order, each with the documents it needs. Read-only unless `edit` is given. */
import { ArrowDown, ArrowUp, CheckCircle2, Clock, Columns2, Eye, EyeOff, FileText, GitFork, Pencil, Plus, Trash2, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import type { ProvidedBy } from '@/institution/checklist/types'
import { timeAllowed, useHours } from '@/institution/settings/lib/workCalendar'
import { departmentName, onlyWhenWords, useChoices, type Choices, type Workflow, type WorkflowDocument, type WorkflowStage } from './workflow'

/** Where something is: a stage by its place, or null for the documents of the whole deal. */
export interface EditStages {
  stage: (at: number) => void
  move: (at: number, by: -1 | 1) => void
  removeStage: (at: number) => void
  document: (stage: number | null, at: number | null) => void     // at null: a new one
  removeDocument: (stage: number | null, at: number) => void
}

export function WorkflowStages({ workflow, edit }: { workflow: Workflow; edit?: EditStages }) {
  const { stages, documents } = workflow
  const choices = useChoices()
  return (
    <>
      {stages.length === 0 && <p className="px-4 py-4 text-[13px] text-muted">No stages yet. A deal needs at least one.</p>}
      <ol className="divide-y divide-border">
        {stages.map((s, i) => (
          <li key={s.id ?? `new-${i}`} className="flex items-start gap-3 px-4 py-3">
            <span className="w-6 h-6 rounded-full bg-ficium/10 grid place-items-center text-[13px] font-bold text-ficium shrink-0" aria-hidden>{i + 1}</span>
            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <h3 className="min-w-0 text-[14px] font-semibold text-ink pt-0.5 wrap-break-word">{s.label}</h3>
                {edit && (
                  <div className="flex items-center shrink-0 -my-1">
                    <Icon label={`Move ${s.label} up`} disabled={i === 0} onClick={() => edit.move(i, -1)}><ArrowUp size={15} /></Icon>
                    <Icon label={`Move ${s.label} down`} disabled={i === stages.length - 1} onClick={() => edit.move(i, 1)}><ArrowDown size={15} /></Icon>
                    <Icon label={`Edit ${s.label}`} onClick={() => edit.stage(i)}><Pencil size={14} /></Icon>
                    <Icon label={`Remove ${s.label}`} danger onClick={() => edit.removeStage(i)}><Trash2 size={14} /></Icon>
                  </div>
                )}
              </div>
              <Facts stage={s} choices={choices} first={i === 0} />
              {s.description && <p className="text-[13px] text-muted mt-1">{s.description}</p>}
              <Documents of={s.label} list={s.documents} edit={edit && {
                open: (at) => edit.document(i, at), remove: (at) => edit.removeDocument(i, at) }} />
            </div>
          </li>
        ))}
      </ol>
      {(documents.length > 0 || edit) && (
        <div className="px-4 py-3 border-t border-border">
          <h3 className="text-[14px] font-semibold text-ink">For the whole deal</h3>
          <p className="text-[13px] text-muted">Documents that no single stage waits for.</p>
          <Documents of="the whole deal" list={documents} edit={edit && {
            open: (at) => edit.document(null, at), remove: (at) => edit.removeDocument(null, at) }} />
        </div>
      )}
    </>
  )
}

function Facts({ stage: s, choices, first }: { stage: WorkflowStage; choices: Choices; first: boolean }) {
  const line = 'flex items-center gap-1 text-[13px]'
  const hours = useHours()
  return (
    <div className="flex items-center gap-x-3 gap-y-0.5 mt-1 flex-wrap">
      {s.department && <span className={`${line} text-ink`}><Users size={12} aria-hidden className="shrink-0" /> {departmentName(s.department, choices)}{s.department_rules?.map((r) => `, or ${departmentName(r.department, choices)} when ${onlyWhenWords(r.when, choices).replace(/^./, (x) => x.toLowerCase())}`)}</span>}
      <span className={`${line} text-muted`}><Clock size={12} aria-hidden /> {timeAllowed(s.sla_hours, hours)}</span>
      {s.alongside && <span className={`${line} ${first ? 'text-red-700' : 'text-ficium'}`}><Columns2 size={12} aria-hidden /> {first ? 'There is no stage before it to run with' : 'At the same time as the stage before'}</span>}
      {s.only_when && <span className={`${line} text-ficium`}><GitFork size={12} aria-hidden className="shrink-0" /> Only when {onlyWhenWords(s.only_when, choices)}</span>}
      {s.approval_route
        ? <span className={`${line} text-amber-700`}><CheckCircle2 size={12} aria-hidden /> {s.decision_source === 'external' ? 'Credit decided in your credit system' : 'Credit decided by your approvers here'}</span>
        : s.requires_maker_checker && <span className={`${line} text-purple-700`}><CheckCircle2 size={12} aria-hidden /> Second person signs off</span>}
      {s.borrower_visible
        ? <span className={`${line} text-green-700`}><Eye size={12} aria-hidden /> {s.borrower_label ? `Client sees "${s.borrower_label}"` : 'Client sees this stage'}</span>
        : <span className={`${line} text-muted`}><EyeOff size={12} aria-hidden /> Hidden from the client</span>}
    </div>
  )
}

const FROM: Record<ProvidedBy, string> = { borrower: 'the client', bank: 'the bank', third_party: 'a third party' }
const about = (d: WorkflowDocument) => [
  `From ${FROM[d.provided_by]}`,
  !d.mandatory && 'optional',
  d.max_age_days && `no older than ${d.max_age_days} days`,
].filter(Boolean).join(' · ')

function Documents({ of, list, edit }: {
  of: string; list: WorkflowDocument[]; edit?: { open: (at: number | null) => void; remove: (at: number) => void }
}) {
  if (list.length === 0 && !edit) return null
  return (
    <>
      {list.length > 0 && (
        <ul className="mt-2 rounded-lg border border-line divide-y divide-line" aria-label={`Documents for ${of}`}>
          {list.map((d, i) => (
            <li key={d.id ?? `new-${i}`} className="flex items-center gap-2.5 px-3 py-2">
              <FileText size={14} className="text-muted shrink-0" aria-hidden />
              <div className="flex-1 min-w-0">
                <p className="text-[13px] text-ink">{d.name}</p>
                <p className="text-[13px] text-muted">{about(d)}</p>
              </div>
              {edit && (
                <div className="flex shrink-0">
                  <Icon label={`Edit ${d.name}`} onClick={() => edit.open(i)}><Pencil size={14} /></Icon>
                  <Icon label={`Remove ${d.name}`} danger onClick={() => edit.remove(i)}><Trash2 size={14} /></Icon>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {edit && (
        <button type="button" onClick={() => edit.open(null)} aria-label={`Add a document for ${of}`}
                className="mt-1.5 min-h-8 flex items-center gap-1.5 text-[13px] text-ficium font-medium hover:opacity-80">
          <Plus size={14} aria-hidden /> Add document
        </button>
      )}
    </>
  )
}

function Icon({ label, danger, disabled, onClick, children }: {
  label: string; danger?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode
}) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}
            className={`w-8 h-8 grid place-items-center rounded-lg text-muted transition-colors disabled:opacity-30 ${
              danger ? 'hover:text-red-700 hover:bg-red-50' : 'hover:text-ficium hover:bg-ficium/8'}`}>
      {children}
    </button>
  )
}
