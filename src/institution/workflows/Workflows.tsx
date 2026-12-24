/** Setup › Workflows: the bank's deal workflows, one card each. Administrators edit; everyone reads. */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ChevronUp, GitBranch, Pencil, Plus } from 'lucide-react'
import { Btn, EmptyState, FormField, InlineAlert, Modal, SkeletonCard, inputCls } from '@/institution/components/primitives'
import { useProducts } from '@/institution/hooks/useInstitution'
import { getTokenPayload } from '@/shared/lib/ficiumAuth'
import { WorkflowEditor } from './WorkflowEditor'
import { WorkflowStages } from './WorkflowStages'
import { coverage, useWorkflow, useWorkflows, type WorkflowRow } from './workflow'

type Sent = { pending: boolean } | null
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export function Workflows() {
  const { data, isError } = useWorkflows()
  const isAdmin = getTokenPayload()?.user_role === 'institution_admin'
  const [choosing, setChoosing] = useState(false)
  const [creating, setCreating] = useState<{ product_code: string | null; label: string } | null>(null)
  const [sent, setSent] = useState<Sent>(null)

  if (isError) return <InlineAlert variant="error">Your workflows could not be loaded. Please refresh.</InlineAlert>
  if (!data) return <div className="space-y-3" aria-busy="true"><SkeletonCard /><SkeletonCard /></div>
  return (
    <div className="space-y-3">
      {sent && (
        <InlineAlert variant="success" onDismiss={() => setSent(null)}>
          {sent.pending ? 'Sent. It takes effect once another administrator approves it.' : 'Saved. New deals follow it from now on.'}
        </InlineAlert>
      )}
      {data.waiting_new.map((w) => <Waiting key={w.waiting_id} what={`A new workflow, "${w.name}",`} by={w.asked_by} mine={w.asked_by_me} />)}

      {creating && (
        <section className="bg-white border border-ficium/40 rounded-2xl" aria-label="New workflow">
          <div className="px-4 py-3 border-b border-border">
            <h2 className="text-[14px] font-semibold text-ink">New workflow</h2>
            <p className="text-[13px] text-muted">{creating.label}</p>
          </div>
          <WorkflowEditor product_code={creating.product_code} onDone={(s) => { setCreating(null); setSent(s) }}
            from={{ name: creating.product_code ? creating.label : '', description: null, is_active: true, stages: [], documents: [] }} />
        </section>
      )}
      {data.workflows.length === 0 && !creating && (
        <EmptyState icon={GitBranch} title="No workflows yet"
          description="One is added for you when Ficium switches a product on. You can also create your own." />
      )}
      {data.workflows.map((w) => <Card key={w.id} row={w} canEdit={isAdmin} onSent={setSent} />)}
      {isAdmin && !creating && <Btn variant="secondary" size="sm" icon={Plus} onClick={() => setChoosing(true)}>New workflow</Btn>}

      {choosing && (
        <ChooseProduct taken={data.workflows.filter((w) => w.is_active).map((w) => w.product_code)} onClose={() => setChoosing(false)}
                       onChoose={(p) => { setChoosing(false); setSent(null); setCreating(p) }} />
      )}
    </div>
  )
}

function Card({ row, canEdit, onSent }: { row: WorkflowRow; canEdit: boolean; onSent: (s: Sent) => void }) {
  const [expanded, setExpanded] = useState(false)
  const [editing, setEditing] = useState(false)
  const { data: workflow, isError } = useWorkflow(row.id, expanded)
  const covers = coverage(row)

  return (
    <section className={`bg-white border rounded-2xl ${editing ? 'border-ficium/40' : 'border-border'}`} aria-label={row.name}>
      <button type="button" className="w-full flex items-center gap-3 px-4 py-3 text-left" aria-expanded={expanded} disabled={editing}
              onClick={() => setExpanded((v) => !v)}>
        <span className="w-9 h-9 rounded-xl bg-ficium/10 grid place-items-center shrink-0"><GitBranch size={16} className="text-ficium" aria-hidden /></span>
        <span className="flex-1 min-w-0">
          <span className="flex items-center gap-2 flex-wrap">
            <span className="text-[14px] font-semibold text-ink">{row.name}</span>
            {!row.is_active && <Tag>Not in use</Tag>}
            {row.waiting_id && <Tag strong>Change waiting</Tag>}
          </span>
          <span className="block text-[13px] text-muted">
            {covers !== row.name && `${covers} · `}{row.stage_count} stage{row.stage_count === 1 ? '' : 's'}
          </span>
        </span>
        {!editing && (expanded ? <ChevronUp size={16} className="text-muted" aria-hidden /> : <ChevronDown size={16} className="text-muted" aria-hidden />)}
      </button>

      {expanded && (
        <div className="border-t border-border">
          {isError && <div className="p-4"><InlineAlert variant="error">This workflow could not be loaded. Please refresh.</InlineAlert></div>}
          {!workflow && !isError && <div className="p-4" aria-busy="true"><SkeletonCard /></div>}
          {workflow && editing && <WorkflowEditor from={workflow} onDone={(s) => { setEditing(false); if (s) onSent(s) }} />}
          {workflow && !editing && (
            <>
              <div className="px-4 py-3 border-b border-border space-y-2.5">
                {row.waiting_id && <Waiting what="A change to this workflow" by={row.asked_by} mine={row.asked_by_me} />}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[13px] text-muted">
                    {row.last_changed_at
                      ? `Last changed ${day(row.last_changed_at)} by ${row.last_changed_by ?? 'an administrator'}${row.last_approved_by ? `, approved by ${row.last_approved_by}` : ''}.`
                      : workflow.description ?? 'Not changed yet.'}
                  </p>
                  {canEdit && !row.waiting_id && <Btn variant="secondary" size="sm" icon={Pencil} onClick={() => { onSent(null); setEditing(true) }}>Edit workflow</Btn>}
                </div>
              </div>
              <WorkflowStages workflow={workflow} />
            </>
          )}
        </div>
      )}
    </section>
  )
}

const Tag = ({ strong = false, children }: { strong?: boolean; children: string }) => (
  <span className={`text-[13px] font-semibold rounded-full px-2 ${strong ? 'text-amber-800 bg-amber-50 border border-amber-200' : 'text-muted bg-ink/6'}`}>{children}</span>
)

function Waiting({ what, by, mine }: { what: string; by: string | null; mine: boolean | null }) {
  return (
    <InlineAlert variant="warning">
      {what} is waiting for a second administrator{mine ? '. You asked for it, so someone else approves it.' : <>{by ? `, asked for by ${by}` : ''}. <Link to="/inbox?section=internal" className="font-semibold underline">Review it</Link></>}
    </InlineAlert>
  )
}

function ChooseProduct({ taken, onChoose, onClose }: {
  taken: (string | null)[]; onChoose: (p: { product_code: string | null; label: string }) => void; onClose: () => void
}) {
  const { data: products = [] } = useProducts()
  const free = [
    ...(taken.includes(null) ? [] : [{ product_code: null, label: coverage({ product_code: null, product_label: null }) }]),
    ...products.filter((p) => !taken.includes(p.code)).map((p) => ({ product_code: p.code as string | null, label: p.label })),
  ]
  const [at, setAt] = useState(0)
  return (
    <Modal open title="New workflow" onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (free[at]) onChoose(free[at]) }}>
        <FormField label="Which product is it for?" hint="A product has one workflow in use. To replace it, stop using the current one first.">
          <select className={inputCls} value={at} aria-label="Which product is it for?" onChange={(e) => setAt(Number(e.target.value))}>
            {free.map((p, i) => <option key={p.product_code ?? '*'} value={i}>{p.label}</option>)}
          </select>
        </FormField>
        <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn type="submit" disabled={!free[at]}>Continue</Btn></div>
      </form>
    </Modal>
  )
}
