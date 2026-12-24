/**
 * RulesPanel — the bank's autobid rules: create, edit (a new version), submit,
 * pause instantly, resume, retire. Opening one shows it in full, and lets a different person
 * approve or reject it (RuleReview).
 */
import { useState } from 'react'
import { Plus, Pause, Play, Send, Archive, Pencil, Undo2 } from 'lucide-react'
import { Btn, EmptyState, InlineAlert, StatusBadge } from '@/institution/components/primitives'
import { DataList, Sub, optionsFrom } from '@/shared/ui/list/DataList'
import { PortalApiError } from '@/shared/lib/portalApi'
import { useRule, useRules, useRuleStep, type RuleStep } from '../hooks/useAutobid'
import { RULE_TONE, STATUS_LABELS, feeSummary, mur, pricingSummary, ruleState } from '../lib/labels'
import type { RuleSummary, Vocabulary } from '../types'
import { RuleBuilder } from './RuleBuilder'
import { RuleReview } from './RuleReview'

function Steps({ r, onEdit, onError }: { r: RuleSummary; onEdit: () => void; onError: (m: string) => void }) {
  const step = useRuleStep()
  const go = async (s: RuleStep) => {
    try { await step.mutateAsync({ id: r.id, step: s }) }
    catch (e) { onError(e instanceof PortalApiError ? e.message : 'That did not work. Please retry.') }
  }
  const busy = step.isPending
  const editing = r.status === 'draft' || r.status === 'rejected'
  return (
    <div className="flex flex-wrap justify-end gap-1.5">
      {r.status === 'draft' && <Btn size="sm" icon={Send} onClick={() => go('submit')} loading={busy}>Submit</Btn>}
      {r.status === 'pending_approval' && r.mine && <span className="self-center text-[13px] text-muted">Waiting for someone else</span>}
      {r.bidding && <Btn size="sm" variant="danger" icon={Pause} onClick={() => go('pause')} loading={busy}>Pause</Btn>}
      {r.paused && r.status !== 'retired' && <Btn size="sm" icon={Play} onClick={() => go('resume')} loading={busy}>Resume</Btn>}
      {editing && <Btn size="sm" variant="ghost" icon={Pencil} onClick={onEdit}>Edit</Btn>}
      {(r.status === 'active' || r.status === 'paused') && <Btn size="sm" variant="ghost" icon={Pencil} onClick={onEdit}>New version</Btn>}
      {!!r.live_version_no && (editing || r.status === 'pending_approval') && (
        <Btn size="sm" variant="ghost" icon={Undo2} onClick={() => go('discard')}>Discard version {r.current_version_no}</Btn>
      )}
      {!r.bidding && r.status !== 'retired' && r.status !== 'pending_approval' && (
        <Btn size="sm" variant="ghost" icon={Archive} onClick={() => go('retire')}>Retire</Btn>
      )}
    </div>
  )
}

function EditRule({ id, vocabulary, onClose }: { id: string; vocabulary: Vocabulary; onClose: () => void }) {
  const { data } = useRule(id)
  if (!data) return null
  return <RuleBuilder vocabulary={vocabulary} existing={data} onClose={onClose} />
}

export function RulesPanel({ vocabulary }: { vocabulary: Vocabulary }) {
  const { data: rules, isLoading } = useRules()
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-[13px] text-muted max-w-2xl">
          The first matching rule (lowest priority number) makes the bid. Every new rule and every change needs a
          second person to approve it. The approved version keeps bidding until
          then. Pausing is instant.
        </p>
        <Btn icon={Plus} onClick={() => setCreating(true)}>New rule</Btn>
      </div>
      {error && <InlineAlert variant="error" onDismiss={() => setError(null)}>{error}</InlineAlert>}
      <DataList id="autobid-rules" label="Rules" items={rules ?? []} loading={isLoading} rowKey={(r) => r.id} initialSort={{ key: 'order', dir: 'asc' }}
        search={(r) => `${r.name} ${pricingSummary(r.action)}`} searchHint="Search rules"
        filters={[{ key: 'status', label: 'Status', options: optionsFrom(rules ?? [], (r) => r.status, (v) => STATUS_LABELS[v as RuleSummary['status']] ?? v), test: (r, v) => r.status === v || ruleState(r).status === v }]}
        columns={[
          { key: 'rule', label: 'Rule', sort: (r) => r.name, cell: (r) => <>{r.name}<Sub>Version {r.live_version_no ?? r.current_version_no ?? '—'}</Sub></> },
          { key: 'order', label: 'Priority', num: true, sort: (r) => r.priority, cell: (r) => r.priority },
          { key: 'status', label: 'Status', sort: (r) => r.status, cell: (r) => { const s = ruleState(r); return <><StatusBadge status={RULE_TONE[s.status] ?? 'inactive'} label={STATUS_LABELS[s.status]} />{s.next && <Sub>{s.next}</Sub>}</> } },
          { key: 'offer', label: 'Offer', cell: (r) => <>{pricingSummary(r.action)}<Sub>{feeSummary(r.action)}</Sub></> },
          { key: 'limits', label: 'Daily limits', sort: (r) => r.guardrails?.max_bids_per_day, cell: (r) => (r.guardrails ? <>{r.guardrails.max_bids_per_day} bids<Sub>{mur(r.guardrails.max_amount_per_day)}</Sub></> : '—') },
          { key: 'by', label: 'Approved by', sort: (r) => r.approved_by_name, cell: (r) => r.approved_by_name ?? '—' },
        ]}
        expand={(r) => <RuleReview id={r.id} />}
        rowActions={(r) => <Steps r={r} onEdit={() => setEditing(r.id)} onError={setError} />}
        empty={<EmptyState title="No rules yet" description="A rule says which requests to bid on and what to offer. Start with one product." />} />
      {creating && <RuleBuilder vocabulary={vocabulary} onClose={() => setCreating(false)} />}
      {editing && <EditRule id={editing} vocabulary={vocabulary} onClose={() => setEditing(null)} />}
    </div>
  )
}
