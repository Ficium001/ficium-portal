/**
 * How the bank's approval chains perform: median time per stage, SLA breaches,
 * and deals lost while waiting in committee (the borrower's window closed first).
 * GET /approval-engine/analytics (inst:approvals or institution admin).
 */
import { currency, locale } from '@/shared/lib/market'
import { useQuery } from '@tanstack/react-query'
import { DataList, Sub } from '@/shared/ui/list/DataList'
import { EmptyState, Figures, SkeletonCard } from '@/institution/components/primitives'
import { portalApi, PortalApiError } from '@/shared/lib/portalApi'

interface StageCycle { template: string; stage: string; median_hours: number | null; sla_breaches: number; total: number }
export interface ApprovalAnalytics {
  stage_cycle_times: StageCycle[]
  lost_in_committee: { deals_lost?: number; amount_lost?: number | string }
}

export const hours = (h: number | null) =>
  h == null ? '—' : h < 1 ? `${Math.round(h * 60)} min` : h < 48 ? `${h.toFixed(1)} h` : `${(h / 24).toFixed(1)} days`

export function ApprovalPerformance() {
  const { data, isLoading, error } = useQuery<ApprovalAnalytics | null>({
    queryKey: ['approval-engine', 'analytics'],
    queryFn: async () => {
      try { return await portalApi.get<ApprovalAnalytics>('/approval-engine/analytics') }
      catch (e) { if (e instanceof PortalApiError && e.status === 403) return null; throw e }
    },
    staleTime: 5 * 60_000,
  })
  if (isLoading) return <SkeletonCard />
  if (error || data === null || data === undefined) {
    return <EmptyState title="Nothing to show" description={data === null ? 'Only approvers and administrators can see how approvals perform.' : 'This could not be loaded. Try again shortly.'} />
  }

  const rows = data.stage_cycle_times
  const decided = rows.reduce((n, r) => n + Number(r.total), 0)
  const breaches = rows.reduce((n, r) => n + Number(r.sla_breaches), 0)
  const lost = Number(data.lost_in_committee.deals_lost ?? 0)
  const lostAmount = Number(data.lost_in_committee.amount_lost ?? 0)
  const slowest = rows.find((r) => r.median_hours != null)

  return (
    <div className="space-y-8">
      <Figures items={[
        { label: 'Slowest step (median)', value: slowest ? hours(slowest.median_hours) : '—', sub: slowest ? `${slowest.template}, ${slowest.stage}` : 'No decisions yet' },
        { label: 'Deadlines missed', value: breaches, sub: `of ${decided} decisions`, alert: breaches > 0 },
        { label: 'Deals lost waiting for approval', value: lost, sub: lost ? `${currency()} ${Math.round(lostAmount).toLocaleString(locale())}` : 'The client’s time to accept ran out first', alert: lost > 0 },
      ]} />
      <DataList id="approval-performance" label="Steps" items={rows} rowKey={(r) => `${r.template}-${r.stage}`} search={(r) => `${r.template} ${r.stage}`} searchHint="Search steps"
        columns={[
          { key: 'stage', label: 'Step', sort: (r) => r.stage, cell: (r) => <>{r.stage}<Sub>{r.template}</Sub></> },
          { key: 'time', label: 'Median time', num: true, sort: (r) => r.median_hours, cell: (r) => hours(r.median_hours) },
          { key: 'late', label: 'Deadlines missed', num: true, sort: (r) => Number(r.sla_breaches), cell: (r) => <span className={Number(r.sla_breaches) > 0 ? 'font-semibold text-red-700' : ''}>{r.sla_breaches}</span> },
          { key: 'total', label: 'Decisions', num: true, sort: (r) => Number(r.total), cell: (r) => r.total },
        ]}
        empty={<EmptyState title="No decisions yet" description="How long each step takes appears here once your approvers have decided something." />} />
    </div>
  )
}
