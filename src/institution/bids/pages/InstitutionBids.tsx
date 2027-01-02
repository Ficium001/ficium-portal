/**
 * Bids (/bids): one page from pricing a request to winning or losing it.
 * To price → Awaiting approval → Live → Won or Lost, the most urgent first in each.
 */
import { useSearchParams } from 'react-router-dom'
import { FileText } from 'lucide-react'
import { Btn, EmptyState, InlineAlert, SectionHeader, SkeletonCard } from '@/institution/components/primitives'
import { SectionTabs } from '@/shared/components/SectionTabs'
import { useModuleAccess } from '@/shared/hooks/useModuleAccess'
import { PageFrame } from '@/shared/components/PageFrame'
import { departmentColumns, departmentFilters } from '@/institution/departments/components/listParts'
import { DataList, optionsFrom } from '@/shared/ui/list/DataList'
import { LIVE, LOST, ShowOlder, TO_PRICE, WON, awaitingAction, awaitingColumns, toPriceAction, who } from '../components/columns'
import { STAGES, STAGE_LABEL, WHY_LOST, useHistory, useWorkspace, type Bid, type Stage, type Workspace } from '../lib/bids'

const EMPTY: Record<Stage, { title: string; help: string }> = {
  to_price: { title: 'Nothing to price', help: 'New requests in your products appear here as clients post them.' },
  awaiting: { title: 'Nothing waiting', help: 'Offers that need a second person show here until someone decides.' },
  live:     { title: 'No live offers', help: 'Offers clients can accept right now show here.' },
  won:      { title: 'No wins yet', help: 'When a client accepts, the deal opens from here.' },
  lost:     { title: 'Nothing lost', help: 'Offers that did not win show here with the reason.' },
}

/** Open on the first stage where this person has something to do. */
function firstStage(w: Workspace): Stage {
  if (w.can.approve && w.awaiting.some((a) => a.can_decide ?? !a.is_mine)) return 'awaiting'
  if (w.can.price && w.counts.to_price > 0) return 'to_price'
  return STAGES.find((s) => w.counts[s] > 0) ?? 'to_price'
}

const EmptyStage = ({ stage }: { stage: Stage }) => <EmptyState icon={FileText} title={EMPTY[stage].title} description={EMPTY[stage].help} />

/** Won and lost keep only the latest; older ones are fetched when asked for. */
function History({ stage, recent, total, canOpenDeal }: { stage: 'won' | 'lost'; recent: Bid[]; total: number; canOpenDeal: boolean }) {
  const h = useHistory(stage)
  const bids = [...recent, ...(h.data?.pages.flat() ?? [])]
  const more = h.data ? h.hasNextPage : total > recent.length
  const open = (b: Bid) => (stage === 'won' && canOpenDeal && b.pipeline_id && (b.answer || !b.answer_due_at) ? `/deals/${b.pipeline_id}` : `/bids/${b.id}`)
  return (
    <DataList id={`bids-${stage}`} label={STAGE_LABEL[stage]} items={bids} rowKey={(b) => b.id} columns={stage === 'won' ? WON : LOST} href={open}
      search={(b) => `${b.product_label} ${who(b)}`} searchHint="Search product or client"
      filters={[
        { key: 'product', label: 'Product', options: optionsFrom(bids, (b) => b.product_label), test: (b, v) => b.product_label === v },
        ...(stage === 'lost' ? [{ key: 'why', label: 'Why', options: optionsFrom(bids, (b) => WHY_LOST[b.closed_reason ?? 'no_decision'].short), test: (b: Bid, v: string) => WHY_LOST[b.closed_reason ?? 'no_decision'].short === v }] : []),
      ]}
      empty={<EmptyStage stage={stage} />}
      footer={<>
        {more && <ShowOlder loading={h.isFetching} onClick={() => { void (h.data ? h.fetchNextPage() : h.refetch()) }} />}
        {h.isError && <p role="alert" className="pt-3 text-[13px] text-red-700">{h.error.message}</p>}
      </>} />
  )
}

function StageList({ stage, w, canOpenDeal }: { stage: Stage; w: Workspace; canOpenDeal: boolean }) {
  const byProduct = <T extends { product_label: string }>(items: T[]) => ({
    key: 'product', label: 'Product', options: optionsFrom(items, (r) => r.product_label), test: (r: T, v: string) => r.product_label === v,
  })
  const words = (r: { product_label: string; consumer_ref: string | null; client_name?: string | null }) => `${r.product_label} ${who(r)}`
  const hint = 'Search product or client'
  if (stage === 'to_price') {
    return <DataList id="bids-to-price" label="To price" items={w.to_price} rowKey={(r) => r.request_id} columns={[...TO_PRICE.slice(0, 1), ...departmentColumns(w.to_price), ...TO_PRICE.slice(1)]} search={words} searchHint={hint}
      filters={[...departmentFilters(w.to_price), byProduct(w.to_price), { key: 'tier', label: 'Tier', options: optionsFrom(w.to_price, (r) => r.ficium_risk_tier), test: (r, v) => r.ficium_risk_tier === v }]}
      rowActions={(r) => toPriceAction(r, w.can.price)} quiet={(r) => !r.licensed} empty={<EmptyStage stage={stage} />} />
  }
  if (stage === 'awaiting') {
    return <DataList id="bids-awaiting" label="Awaiting approval" items={w.awaiting} rowKey={(a) => a.action_id} columns={awaitingColumns(w.market?.apr_label ?? 'APR')} search={words} searchHint={hint}
      filters={[byProduct(w.awaiting), { key: 'mine', label: 'Asked by', options: [{ value: 'me', label: 'Me' }, { value: 'others', label: 'Others' }], test: (a, v) => a.is_mine === (v === 'me') }]}
      rowActions={(a) => awaitingAction(a, w.can.approve)} empty={<EmptyStage stage={stage} />} />
  }
  if (stage === 'live') {
    return <DataList id="bids-live" label="Live" items={w.live} rowKey={(b) => b.id} columns={LIVE} href={(b) => `/bids/${b.id}`} search={words} searchHint={hint}
      filters={[byProduct(w.live), { key: 'improve', label: 'Better terms', options: [{ value: 'yes', label: 'Can be improved' }], test: (b) => b.can_improve }]}
      empty={<EmptyStage stage={stage} />} />
  }
  return <History key={stage} stage={stage} recent={w[stage]} total={w.counts[stage]} canOpenDeal={canOpenDeal} />
}

export default function InstitutionBids() {
  const [params, setParams] = useSearchParams()
  const { data: w, isLoading, isError, error, refetch } = useWorkspace()
  const { allowed: canOpenDeal } = useModuleAccess('inst:pipeline')

  if (isLoading) return <PageFrame><SectionHeader title="Bids" /><SkeletonCard /></PageFrame>
  if (isError || !w) {
    return (
      <PageFrame>
        <SectionHeader title="Bids" />
        <InlineAlert variant="error">{error?.message ?? 'Bids could not be loaded.'}</InlineAlert>
        <div className="mt-3"><Btn variant="secondary" size="sm" onClick={() => refetch()}>Try again</Btn></div>
      </PageFrame>
    )
  }

  const asked = params.get('stage') as Stage | null
  const stage = asked && STAGES.includes(asked) ? asked : firstStage(w)
  return (
    <PageFrame>
      <SectionHeader title="Bids"
        subtitle={w.win_rate_pct == null ? 'From a client’s request to your deal.'
          : `You win ${w.win_rate_pct}% of the offers clients decide on.`} />
      {w.market?.status !== 'live' && (
        <div className="mb-4"><InlineAlert variant="warning">
          {w.market ? `Bidding is not open in ${w.market.country_name} yet.` : 'Your bank’s country is not set up on Ficium yet. Ask Ficium.'}
        </InlineAlert></div>
      )}
      <SectionTabs idPrefix="bids" label="Bid stages" active={stage} onChange={(s) => setParams({ stage: s }, { replace: true })}
                   tabs={STAGES.map((s) => ({ key: s, label: STAGE_LABEL[s], badge: w.counts[s] || undefined }))} />
      <div role="tabpanel" id={`bids-panel-${stage}`} aria-labelledby={`bids-tab-${stage}`} className="mt-5">
        <StageList key={stage} stage={stage} w={w} canOpenDeal={canOpenDeal} />
      </div>
    </PageFrame>
  )
}
