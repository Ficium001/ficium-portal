/**
 * Approvals › Credit decisions (/inbox?section=credit) — facilities and offers the bank's credit
 * rules send to this person or their committee. A row opens the decision.
 * Data: useApprovalInbox → portal-api /approval-engine/inbox
 */
import { currency } from '@/shared/lib/market'
import { useState } from 'react'
import { Scale } from 'lucide-react'
import { useApprovalInbox } from '@/institution/hooks/useApprovalEngine'
import type { ApprovalInboxItem } from '@/institution/types/approvalEngine'
import { SectionHeader, EmptyState, InlineAlert } from '@/institution/components/primitives'
import { DataList, Sub, optionsFrom, type Column } from '@/shared/ui/list/DataList'
import { DecisionDrawer } from '../components/DecisionDrawer'
import { SlaChip } from '../components/SlaChip'
import { PageFrame } from '@/shared/components/PageFrame'

const text = (v: unknown) => (v == null ? '' : String(v))
const plain = (v: string) => { const s = v.replace(/_/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1) }
const product = (i: ApprovalInboxItem) => text(i.entity_snapshot.product_label) || plain(text(i.entity_snapshot.product_type)) || plain(i.entity_type)
const amount = (i: ApprovalInboxItem) => (i.entity_snapshot.amount == null ? null : Number(i.entity_snapshot.amount))
/** The bank's name for the tier when it has its own (Setup › Client tiers). */
const tier = (i: ApprovalInboxItem) => [text(i.entity_snapshot.risk_tier_name), text(i.entity_snapshot.risk_tier)].filter(Boolean).join(', ')

/** Who made the offer. */
const department = (i: ApprovalInboxItem) => text(i.entity_snapshot.department)

const COLUMNS: Column<ApprovalInboxItem>[] = [
  { key: 'what', label: 'To decide', sort: product, cell: (i) => <>{product(i)}<Sub>{[plain(i.entity_type), text(i.entity_snapshot.borrower_name)].filter(Boolean).join(', ')}</Sub></> },
  { key: 'amount', label: 'Amount', num: true, sort: amount, cell: (i) => amount(i) === null ? '—' : <span className="font-semibold">{text(i.entity_snapshot.currency) || currency()} {amount(i)!.toLocaleString()}</span> },
  { key: 'terms', label: 'Terms', cell: (i) => [i.entity_snapshot.rate != null && `${i.entity_snapshot.rate}%`, i.entity_snapshot.term_months != null && `${i.entity_snapshot.term_months} months`].filter(Boolean).join(', ') || '—' },
  { key: 'tier', label: 'Client tier', sort: tier, cell: (i) => tier(i) || '—' },
  { key: 'department', label: 'Department', sort: department, cell: (i) => department(i) || '—' },
  { key: 'step', label: 'Step', sort: (i) => i.stage_name, cell: (i) => <>{i.stage_name}{i.stage_type === 'committee' && i.quorum_value != null && <Sub>{i.approvals_in} of {i.quorum_value} votes</Sub>}</> },
  { key: 'due', label: 'Due', sort: (i) => i.due_at, cell: (i) => <SlaChip startedAt={i.started_at} dueAt={i.due_at} /> },
]

export default function ApprovalChainsInbox() {
  const { data = [], isLoading, isError } = useApprovalInbox()
  const [selected, setSelected] = useState<ApprovalInboxItem | null>(null)
  return (
    <PageFrame>
      <SectionHeader title="Credit decisions" subtitle="Facilities and offers your bank’s credit rules send to you or your committee." />
      {isError ? <InlineAlert variant="error">Your decisions could not be loaded. Try again shortly.</InlineAlert> : (
        <DataList id="credit" label="Credit decisions" items={data} loading={isLoading} rowKey={(i) => i.stage_instance_id} columns={data.some(department) ? COLUMNS : COLUMNS.filter((c) => c.key !== 'department')} onOpen={setSelected}
          search={(i) => `${product(i)} ${i.stage_name} ${text(i.entity_snapshot.borrower_name)}`} searchHint="Search product, step or client"
          filters={[
            { key: 'type', label: 'Type', options: optionsFrom(data, (i) => i.entity_type, plain), test: (i, v) => i.entity_type === v },
            { key: 'step', label: 'Step', options: optionsFrom(data, (i) => i.stage_name), test: (i, v) => i.stage_name === v },
          ]}
          empty={<EmptyState icon={Scale} title="Nothing waits for you" description="When a facility or an offer reaches a step you decide, it appears here." />} />
      )}
      {selected && <DecisionDrawer item={selected} onClose={() => setSelected(null)} />}
    </PageFrame>
  )
}
