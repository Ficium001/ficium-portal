/**
 * Editing a workflow: every change is made to a draft here, then sent as one request, so the second
 * administrator decides on the whole of it once.
 */
import { useEffect, useState } from 'react'
import { useBlocker } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { Btn, ConfirmModal, FormField, InlineAlert, inputCls } from '@/institution/components/primitives'
import { DocumentModal } from './DocumentModal'
import { StageModal } from './StageModal'
import { WorkflowStages } from './WorkflowStages'
import { editable, moved, useSendWorkflow, type SavedWorkflow, type Workflow, type WorkflowDocument } from './workflow'

type Open = { stage: number | null } | { document: number | null; of: number | null } | null

export function WorkflowEditor({ from, product_code, onDone }: {
  from: SavedWorkflow | Workflow            // a saved one, or the start of a new one
  product_code?: string | null              // of a new one
  onDone: (sent: { pending: boolean } | null) => void
}) {
  const [start] = useState(() => editable(from))
  const [draft, setDraft] = useState<Workflow>(start)
  const [open, setOpen] = useState<Open>(null)
  const send = useSendWorkflow()
  const saved = 'id' in from ? from : null
  const dirty = !saved || JSON.stringify(draft) !== JSON.stringify(start)

  const leaving = useBlocker(({ currentLocation, nextLocation }) =>
    dirty && !send.isSuccess && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => {
    if (!dirty) return
    const ask = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [dirty])

  const set = (part: Partial<Workflow>) => { send.reset(); setDraft((d) => ({ ...d, ...part })) }
  const docsOf = (of: number | null) => (of === null ? draft.documents : draft.stages[of]?.documents ?? [])
  const setDocs = (of: number | null, documents: WorkflowDocument[]) =>
    set(of === null ? { documents } : { stages: draft.stages.map((s, i) => (i === of ? { ...s, documents } : s)) })
  /** Put `item` at `at`, or at the end when it is new. */
  const put = <T,>(list: T[], at: number | null, item: T) => (at === null ? [...list, item] : list.map((x, i) => (i === at ? item : x)))

  const creditGone = start.stages.some((s) => s.approval_route) && !draft.stages.some((s) => s.approval_route)
  const problem = !draft.name.trim() ? 'Name the workflow.'
    : draft.is_active && draft.stages.length === 0 ? 'Add at least one stage before using this workflow.' : null

  const submit = () => {
    const body = { ...draft, name: draft.name.trim(), description: draft.description?.trim() || null }
    send.mutate(saved ? { id: saved.id, version: saved.version, body } : { product_code: product_code ?? null, body }, { onSuccess: onDone })
  }

  return (
    <div>
      <div className="px-4 py-4 space-y-4 border-b border-border">
        <div className="grid sm:grid-cols-2 gap-3">
          <FormField label="Workflow name" required>
            <input className={inputCls} value={draft.name} maxLength={120} aria-label="Workflow name" onChange={(e) => set({ name: e.target.value })} />
          </FormField>
          <FormField label="Note for your team">
            <input className={inputCls} value={draft.description ?? ''} maxLength={500} aria-label="Note for your team" onChange={(e) => set({ description: e.target.value })} />
          </FormField>
        </div>
        <label className="flex items-start gap-2.5 cursor-pointer text-[13px] text-ink">
          <input type="checkbox" className="mt-0.5 accent-ficium" checked={draft.is_active} onChange={(e) => set({ is_active: e.target.checked })} />
          <span>In use<span className="block text-muted">New deals follow it. Your bank can&apos;t make offers on a product that no workflow covers.</span></span>
        </label>
      </div>

      <WorkflowStages workflow={draft} edit={{
        stage: (stage) => setOpen({ stage }),
        move: (at, by) => set({ stages: moved(draft.stages, at, by) }),
        removeStage: (at) => set({ stages: draft.stages.filter((_, i) => i !== at) }),
        document: (of, at) => setOpen({ document: at, of }),
        removeDocument: (of, at) => setDocs(of, docsOf(of).filter((_, i) => i !== at)),
      }} />
      <div className="px-4 pb-3">
        <Btn variant="secondary" size="sm" icon={Plus} onClick={() => setOpen({ stage: null })}>Add stage</Btn>
      </div>

      <div className="sticky bottom-0 bg-white rounded-b-2xl border-t border-border px-4 py-3 space-y-2.5">
        {creditGone && <InlineAlert variant="warning">No stage decides credit any more. Deals would reach payout without a credit decision.</InlineAlert>}
        {send.error && <InlineAlert variant="error">{send.error.message}</InlineAlert>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[13px] text-muted">{problem ?? (dirty ? 'Nothing changes until you send it and another administrator approves it.' : 'No changes yet.')}</p>
          <div className="flex gap-2 ml-auto">
            <Btn variant="ghost" size="sm" onClick={() => onDone(null)}>{dirty ? 'Discard' : 'Close'}</Btn>
            <Btn size="sm" loading={send.isPending} disabled={!dirty || problem !== null} onClick={submit}>Send for approval</Btn>
          </div>
        </div>
      </div>

      {open && 'stage' in open && (
        <StageModal first={(open.stage ?? draft.stages.length) === 0} stage={open.stage === null ? null : draft.stages[open.stage] ?? null} onClose={() => setOpen(null)}
                    onSave={(s) => { set({ stages: put(draft.stages, open.stage, s) }); setOpen(null) }} />
      )}
      {open && 'document' in open && (
        <DocumentModal document={open.document === null ? null : docsOf(open.of)[open.document] ?? null} onClose={() => setOpen(null)}
                       onSave={(d) => { setDocs(open.of, put(docsOf(open.of), open.document, d)); setOpen(null) }} />
      )}
      <ConfirmModal open={leaving.state === 'blocked'} title="Leave without sending?" description="Your changes to this workflow will be lost."
                    confirmLabel="Leave" onConfirm={() => leaving.proceed?.()} onClose={() => leaving.reset?.()} />
    </div>
  )
}
