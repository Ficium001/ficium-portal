/** ActivityPanel — every autobid evaluation for this bank, newest first, with why. */
import { locale } from '@/shared/lib/market'
import { useState } from 'react'
import { EmptyState, FilterPills, StatusBadge } from '@/institution/components/primitives'
import { DataList, Sub, optionsFrom } from '@/shared/ui/list/DataList'
import { useExecutions } from '../hooks/useAutobid'
import { OUTCOMES, mur, pricingWhy } from '../lib/labels'
import type { Execution, Outcome } from '../types'

type Filter = 'all' | 'bid_placed' | 'queued_for_approval' | 'no_match' | 'declined_by_rule'
  | 'engine_unavailable' | 'error'
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'bid_placed', label: 'Sent' },
  { key: 'queued_for_approval', label: 'Waiting' },
  { key: 'no_match', label: 'No match' },
  { key: 'declined_by_rule', label: 'Grid: no bid' },
  { key: 'engine_unavailable', label: 'Engine' },
  { key: 'error', label: 'Errors' },
]

function why(e: Execution): string {
  const d = e.detail
  const pricing = pricingWhy(d.pricing)
  if (e.outcome === 'bid_placed' || e.outcome === 'queued_for_approval')
    return `${d.rate_pct}% on ${mur(Number(d.amount ?? 0))} for ${d.term_months} months`
      + (pricing ? ` · ${pricing}` : '')
  if (d.reason) return String(d.reason) + (pricing ? ` · ${pricing}` : '')
  if (d.engine?.reason) return String(d.engine.reason)
  if (e.outcome === 'no_match') return `Checked ${String(d.rules_checked ?? 0)} active rule(s)`
  return ''
}

const outcome = (e: Execution) => OUTCOMES[e.outcome as Outcome]
const rule = (e: Execution) => e.rule_name ?? (e.detail.engine ? 'Your engine' : '—')

export function ActivityPanel() {
  // Filtered by the server, so a rare outcome isn't hidden behind the latest 200 of everything.
  const [filter, setFilter] = useState<Filter>('all')
  const { data = [], isLoading } = useExecutions(filter)
  return (
    <div className="space-y-4">
    <FilterPills options={FILTERS} value={filter} onChange={setFilter} />
    <DataList key={filter} id="autobid-activity" label="Activity" items={data} loading={isLoading} rowKey={(e) => String(e.id)}
      search={(e) => `${e.loan_request_id} ${rule(e)} ${why(e)}`} searchHint="Search request, rule or reason"
      filters={[
        { key: 'rule', label: 'Rule', options: optionsFrom(data, rule), test: (e, v) => rule(e) === v },
      ]}
      columns={[
        { key: 'request', label: 'Request', cell: (e) => e.loan_request_id.slice(0, 8) },
        { key: 'when', label: 'When', sort: (e) => e.occurred_at, cell: (e) => new Date(e.occurred_at).toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' }) },
        { key: 'outcome', label: 'Outcome', sort: (e) => outcome(e)?.label ?? e.outcome, cell: (e) => <StatusBadge status={outcome(e)?.tone ?? 'inactive'} label={outcome(e)?.label ?? e.outcome} /> },
        { key: 'rule', label: 'Rule', sort: rule, cell: rule },
        { key: 'why', label: 'Why', cell: (e) => <>{why(e) || '—'}{e.detail.engine?.reference && <Sub>Your reference {e.detail.engine.reference}</Sub>}</> },
      ]}
      empty={<EmptyState title="Nothing yet" description="Each new request your bank can bid on shows up here with what autobid did and why." />} />
    </div>
  )
}
