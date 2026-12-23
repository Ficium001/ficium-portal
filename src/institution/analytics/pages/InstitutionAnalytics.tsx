/**
 * Analytics (/analytics, inst:analytics) — how the bank's offers do: overall, by product and
 * against the market, over a chosen period. Data: useAnalytics (portal-api).
 */
import { useMemo } from 'react'
import { ChartColumn } from 'lucide-react'
import { useAnalytics, usePeriodSelector } from '../hooks/useAnalytics'
import { EmptyState, Figures, FilterPills, InlineAlert, SectionHeader } from '@/institution/components/primitives'
import { PageFrame } from '@/shared/components/PageFrame'
import { SectionTabs } from '@/shared/components/SectionTabs'
import { formatAmount, formatProductType } from '@/shared/lib/format'
import { useUrlTab } from '@/shared/lib/useUrlTab'
import LineChart, { type ChartPoint } from '@/shared/ui/dashboard/LineChart'
import { DataList } from '@/shared/ui/list/DataList'

const whole = (v: number) => formatAmount(Math.round(v))

export default function InstitutionAnalytics() {
  const { days, setDays, options } = usePeriodSelector(30)
  const { data, isLoading, error } = useAnalytics(days)
  const [tab, setTab] = useUrlTab(['overview', 'products', 'market'] as const)

  // Every nth day, so the labels stay readable.
  const chart: ChartPoint[] = useMemo(() => {
    const trend = data?.bid_trend ?? []
    const step = days <= 7 ? 1 : days <= 30 ? 3 : 7
    return trend.filter((_, i) => i % step === 0 || i === trend.length - 1).map((p) => ({ label: p.date, value: p.bids }))
  }, [data, days])

  const s = data?.summary
  const none = !isLoading && s?.total_bids === 0
  const nothing = <EmptyState icon={ChartColumn} title="No offers in this period" description={`You sent no offers in the last ${days} days. Choose a longer period, or price a request.`} />
  return (
    <PageFrame>
      <SectionHeader title="Analytics" subtitle="How your offers do, by product and against the market."
        actions={<FilterPills options={options.map((o) => ({ key: String(o.value), label: o.label }))} value={String(days)} onChange={(v) => setDays(Number(v))} />} />
      {error && <div className="mb-5"><InlineAlert variant="error">Analytics could not be loaded. Try again shortly.</InlineAlert></div>}
      <SectionTabs idPrefix="analytics" label="Analytics" active={tab} onChange={setTab}
        tabs={[{ key: 'overview', label: 'Overview' }, { key: 'products', label: 'By product' }, { key: 'market', label: 'Against the market' }]} />
      <div role="tabpanel" id={`analytics-panel-${tab}`} aria-labelledby={`analytics-tab-${tab}`} className="mt-6">
        {tab === 'overview' && (none ? nothing : <>
          <Figures loading={isLoading} items={[
            { label: 'Offers sent', value: s?.total_bids ?? '—' },
            { label: 'Win rate', value: s ? `${s.win_rate_pct}%` : '—' },
            { label: 'Value of deals won', value: s ? whole(s.total_deal_value) : '—' },
            { label: 'Average rate offered', value: s ? `${s.avg_rate_offered_pct}%` : '—' },
          ]} />
          <section className="mt-9" aria-label="Offers sent, day by day">
            <h2 className="text-[16px] font-semibold text-ink mb-2">Offers sent, day by day</h2>
            {chart.length > 0 && <LineChart data={chart} unit="offers" ariaLabel="Offers sent over time" />}
          </section>
        </>)}
        {tab === 'products' && (
          <DataList id="analytics-products" label="Products" items={data?.by_product ?? []} loading={isLoading} rowKey={(p) => p.product_type} initialSort={{ key: 'value', dir: 'desc' }}
            search={(p) => p.product_label} searchHint="Search products" empty={nothing}
            columns={[
              { key: 'product', label: 'Product', sort: (p) => p.product_label, cell: (p) => p.product_label },
              { key: 'bids', label: 'Offers', num: true, sort: (p) => p.total_bids, cell: (p) => p.total_bids },
              { key: 'won', label: 'Won', num: true, sort: (p) => p.accepted, cell: (p) => p.accepted },
              { key: 'rate', label: 'Win rate', num: true, sort: (p) => p.win_rate_pct, cell: (p) => <span className="font-semibold">{p.win_rate_pct}%</span> },
              { key: 'avg', label: 'Average rate', num: true, sort: (p) => p.avg_rate_pct, cell: (p) => `${p.avg_rate_pct}%` },
              { key: 'value', label: 'Value won', num: true, sort: (p) => p.total_value, cell: (p) => whole(p.total_value) },
            ]} />
        )}
        {tab === 'market' && (
          <DataList id="analytics-market" label="Against the market" items={data?.competitiveness ?? []} loading={isLoading} rowKey={(c) => c.product_type}
            search={(c) => formatProductType(c.product_type)} searchHint="Search products"
            empty={<EmptyState icon={ChartColumn} title="Nothing to compare yet" description="This appears once you and other banks have offers on the same products." />}
            columns={[
              { key: 'product', label: 'Product', sort: (c) => formatProductType(c.product_type), cell: (c) => formatProductType(c.product_type) },
              { key: 'mine', label: 'Your win rate', num: true, sort: (c) => c.my_win_rate_pct, cell: (c) => <span className="font-semibold">{c.my_win_rate_pct}%</span> },
              { key: 'market', label: 'Market average', num: true, sort: (c) => c.market_win_rate_pct, cell: (c) => `${c.market_win_rate_pct}%` },
              { key: 'gap', label: 'Difference', num: true, sort: (c) => c.my_win_rate_pct - c.market_win_rate_pct, cell: (c) => {
                const gap = Math.round((c.my_win_rate_pct - c.market_win_rate_pct) * 10) / 10
                return <span className={gap >= 0 ? 'text-emerald-800' : 'text-red-700'}>{gap === 0 ? 'Same' : `${Math.abs(gap)} points ${gap > 0 ? 'ahead' : 'behind'}`}</span>
              } },
            ]} />
        )}
      </div>
    </PageFrame>
  )
}
