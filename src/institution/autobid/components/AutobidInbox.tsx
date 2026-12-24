/** Inbox queue: autobid rules and setting changes waiting for this person's approval. */
import { useState } from 'react'
import { EmptyState, InlineAlert, SectionHeader, SkeletonCard } from '@/institution/components/primitives'
import { PageFrame } from '@/shared/components/PageFrame'
import { DataList, Sub } from '@/shared/ui/list/DataList'
import { useAutobidOverview, useRules } from '../hooks/useAutobid'
import { feeSummary, mur, pricingSummary } from '../lib/labels'
import { Steps } from './RulesPanel'
import { PendingChange } from './SetupPanel'

export function AutobidInbox() {
  const overview = useAutobidOverview()
  const licensed = overview.data?.licensed === true
  const rules = useRules(licensed)
  const [error, setError] = useState<string | null>(null)
  const header = <SectionHeader title="Autobid changes" subtitle="Autobid rules and settings take effect only after a second person approves them." />
  if (overview.isLoading) return <PageFrame>{header}<SkeletonCard /></PageFrame>
  if (!overview.data || overview.data.licensed !== true) {
    return <PageFrame>{header}<EmptyState title="Autobid is not part of your plan" description="Ask Ficium to add the Autobid module." /></PageFrame>
  }
  const o = overview.data.data
  const waiting = (rules.data ?? []).filter((r) => r.status === 'pending_approval')
  return (
    <PageFrame>
      {header}
      {error && <div className="mb-4"><InlineAlert variant="error" onDismiss={() => setError(null)}>{error}</InlineAlert></div>}
      {o.pending_change && <div className="mb-8"><PendingChange o={o} /></div>}
      {(waiting.length > 0 || rules.isLoading || !o.pending_change) && (
        <DataList id="autobid-approvals" label="Rules waiting" items={waiting} loading={rules.isLoading} rowKey={(r) => r.id}
          columns={[
            { key: 'rule', label: 'Rule', sort: (r) => r.name, cell: (r) => <>{r.name}<Sub>Version {r.current_version_no}, priority {r.priority}</Sub></> },
            { key: 'by', label: 'Asked by', sort: (r) => r.submitted_by_name, cell: (r) => r.submitted_by_name ?? '—' },
            { key: 'offer', label: 'Offer', cell: (r) => <>{pricingSummary(r.action)}<Sub>{feeSummary(r.action)}</Sub></> },
            { key: 'limits', label: 'Daily limits', cell: (r) => (r.guardrails ? <>{r.guardrails.max_bids_per_day} bids<Sub>{mur(r.guardrails.max_amount_per_day)}</Sub></> : '—') },
          ]}
          rowActions={(r) => <Steps r={r} mayApprove={o.me.may_approve} onEdit={() => undefined} onError={setError} />}
          empty={<EmptyState title="Nothing is waiting" description="Autobid rules and setting changes that need a second person appear here." />} />
      )}
    </PageFrame>
  )
}
