/**
 * Bids (/bids): one page from pricing a request to winning or losing it.
 * To price → Awaiting approval → Live → Won or Lost, the most urgent first in each.
 */
import { useSearchParams } from 'react-router-dom'
import { FileText } from 'lucide-react'
import { Btn, EmptyState, InlineAlert, SectionHeader, SkeletonCard } from '@/institution/components/primitives'
import { SectionTabs } from '@/shared/components/SectionTabs'
import { useModuleAccess } from '@/shared/hooks/useModuleAccess'
import { AwaitingRow, LiveRow, LostRow, ToPriceRow, WonRow } from '../components/Rows'
import { STAGES, STAGE_LABEL, useHistory, useWorkspace, type Bid, type Stage, type Workspace } from '../lib/bids'

const EMPTY: Record<Stage, { title: string; help: string }> = {
  to_price: { title: 'Nothing to price', help: 'New requests in your products appear here as clients post them.' },
  awaiting: { title: 'Nothing waiting', help: 'Offers that need a second person show here until someone decides.' },
  live:     { title: 'No live offers', help: 'Offers clients can accept right now show here.' },
  won:      { title: 'No wins yet', help: 'When a client accepts, the deal opens from here.' },
  lost:     { title: 'Nothing lost', help: 'Offers that did not win show here with the reason.' },
}

/** Open on the first stage where this person has something to do. */
function firstStage(w: Workspace): Stage {
  if (w.can.approve && w.awaiting.some((a) => !a.is_mine)) return 'awaiting'
  if (w.can.price && w.counts.to_price > 0) return 'to_price'
  return STAGES.find((s) => w.counts[s] > 0) ?? 'to_price'
}

function Older({ stage, shown, total, row }: { stage: 'won' | 'lost'; shown: number; total: number; row: (b: Bid) => React.ReactNode }) {
  const h = useHistory(stage)
  const pages = h.data?.pages ?? []
  const more = h.data ? h.hasNextPage : total > shown
  return (
    <>
      {pages.flat().map(row)}
      {more && (
        <li className="p-3 text-center">
          <Btn variant="ghost" size="sm" loading={h.isFetching} onClick={() => (h.data ? h.fetchNextPage() : h.refetch())}>Show older</Btn>
        </li>
      )}
      {h.isError && <li className="px-5 py-3 text-[13px] text-bad">{h.error.message}</li>}
    </>
  )
}

export default function InstitutionBids() {
  const [params, setParams] = useSearchParams()
  const { data: w, isLoading, isError, error, refetch } = useWorkspace()
  const { allowed: canOpenDeal } = useModuleAccess('inst:pipeline')

  if (isLoading) return <main className="p-4 sm:p-6 lg:p-8 max-w-[1200px] mx-auto space-y-4"><SkeletonCard /><SkeletonCard /></main>
  if (isError || !w) {
    return (
      <main className="p-4 sm:p-6 lg:p-8 max-w-[1200px] mx-auto">
        <InlineAlert variant="error">{error?.message ?? 'Bids could not be loaded.'}</InlineAlert>
        <div className="mt-3"><Btn variant="secondary" size="sm" onClick={() => refetch()}>Try again</Btn></div>
      </main>
    )
  }

  const asked = params.get('stage') as Stage | null
  const stage = asked && STAGES.includes(asked) ? asked : firstStage(w)
  const rows = {
    to_price: w.to_price.map((r) => <ToPriceRow key={r.request_id} r={r} canPrice={w.can.price} />),
    awaiting: w.awaiting.map((a) => <AwaitingRow key={a.action_id} a={a} canApprove={w.can.approve} aprLabel={w.market?.apr_label ?? 'APR'} />),
    live:     w.live.map((b) => <LiveRow key={b.id} b={b} />),
    won:      w.won.map((b) => <WonRow key={b.id} b={b} canOpenDeal={canOpenDeal} />),
    lost:     w.lost.map((b) => <LostRow key={b.id} b={b} />),
  }[stage]

  return (
    <main className="p-4 sm:p-6 lg:p-8 max-w-[1200px] mx-auto">
      <SectionHeader title="Bids"
        subtitle={w.win_rate_pct == null ? 'From a client’s request to your deal'
          : `You win ${w.win_rate_pct}% of the offers clients decide on`} />
      {w.market?.status !== 'live' && (
        <div className="mb-4"><InlineAlert variant="warning">
          {w.market ? `Bidding is not open in ${w.market.country_name} yet.` : 'Your bank’s country is not set up on Ficium yet. Ask Ficium.'}
        </InlineAlert></div>
      )}
      <SectionTabs idPrefix="bids" label="Bid stages" active={stage} onChange={(s) => setParams({ stage: s }, { replace: true })}
                   tabs={STAGES.map((s) => ({ key: s, label: STAGE_LABEL[s], badge: w.counts[s] || undefined }))} />
      <div role="tabpanel" id={`bids-panel-${stage}`} aria-labelledby={`bids-tab-${stage}`} className="mt-4">
        {rows.length === 0 ? <EmptyState icon={FileText} title={EMPTY[stage].title} description={EMPTY[stage].help} /> : (
          <ul className="bg-white rounded-xl border border-ink/[0.07] overflow-hidden">
            {rows}
            {(stage === 'won' || stage === 'lost') && (
              <Older key={stage} stage={stage} shown={w[stage].length} total={w.counts[stage]}
                     row={(b) => (stage === 'won' ? <WonRow key={b.id} b={b} canOpenDeal={canOpenDeal} /> : <LostRow key={b.id} b={b} />)} />
            )}
          </ul>
        )}
      </div>
    </main>
  )
}
