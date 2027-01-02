/**
 * Price an offer (/bids/new/:requestId) or improve a live one (/bids/:bidId/improve).
 * Left: the terms. Right: exactly what the client will see, worked out by the API as you type,
 * with anything that would stop the offer said before it is sent.
 */
import { shownTier } from '@/institution/client-tiers/lib/tiers'
import { PageFrame } from '@/shared/components/PageFrame'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, FileText } from 'lucide-react'
import { Btn, EmptyState, InlineAlert, SkeletonCard } from '@/institution/components/primitives'
import { useMarketplace, useProducts } from '@/institution/hooks/useInstitution'
import { formatRate } from '@/shared/lib/format'
import {
  dateTime, headline, money, timeLeft, useBid, useLimits, useQuote, useReferences, useSendOffer, useWorkspace,
  type Bid, type Market, type Pricing, type SendResult, type Target, type Terms,
} from '../lib/bids'
import { formFromBid, startForm, toTerms, type OfferForm } from '../lib/form'
import { CounterOffer } from '../components/CounterOffer'
import { RequestDepartment } from '@/institution/departments/components/RequestDepartment'
import { ClientView } from '../components/ClientView'
import { OfferFields } from '../components/OfferFields'

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  const json = JSON.stringify(value)      // a new object with the same content is not a change
  useEffect(() => { const t = setTimeout(() => setV(JSON.parse(json) as T), ms); return () => clearTimeout(t) }, [json, ms])
  return v
}

interface Subject {
  target: Target; title: string; summary: string; closes: string; currency: string; pricing: Pricing
  productCode?: string; productId?: string; start: OfferForm; before?: Bid
  split: { product_type: string; product_label: string }[]
  /** What the client asked for. */
  asked: number
}

function Editor({ s, market }: { s: Subject; market: Market | null }) {
  const [form, setForm] = useState(s.start)
  const [done, setDone] = useState<SendResult | null>(null)
  const { data: refs = [] } = useReferences()
  const { data: limits = [] } = useLimits()
  const { data: products = [] } = useProducts()
  const send = useSendOffer(s.target)
  const navigate = useNavigate()

  const byCode = useMemo(() => Object.fromEntries(refs.filter((r) => r.is_active).map((r) => [r.code, Number(r.rate_pct)])), [refs])
  const now = toTerms(form, byCode, s.pricing, s.asked)
  const terms = 'terms' in now ? now.terms : null
  const settled = useDebounced<Terms | null>(terms, 350)
  const quote = useQuote(s.target, settled)
  const fresh = terms !== null && JSON.stringify(settled) === JSON.stringify(terms) && !quote.isPlaceholderData && !!quote.data
  const problem = quote.data?.problem ?? null
  const productId = s.productId ?? products.find((p) => p.code === s.productCode)?.id
  const improving = 'bid_id' in s.target
  const left = timeLeft(s.closes)

  if (done) {
    const live = done.status === 'live'
    return (
      <div className="max-w-xl">
        <InlineAlert variant="success">
          {live ? (improving ? 'Done. The client sees the better terms now.' : 'Done. The client has your offer.')
                : (improving ? 'Sent to a colleague to approve. The client keeps the current offer until then.'
                             : 'Sent to a colleague to approve. The client sees nothing until then.')}
        </InlineAlert>
        <div className="flex flex-wrap gap-2 mt-4">
          <Btn onClick={() => navigate('/bids?stage=to_price')}>Price the next request</Btn>
          <Btn variant="secondary" onClick={() => navigate(live ? '/bids?stage=live' : '/bids?stage=awaiting')}>See it in Bids</Btn>
        </div>
      </div>
    )
  }

  return (
    <div className="grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-6 items-start">
      <section className="bg-white rounded-xl border border-line p-5 sm:p-6">
        <OfferFields form={form} set={(p) => setForm((f) => ({ ...f, ...p }))} refs={refs}
                     limits={limits.find((l) => l.product_id === productId && l.enabled)}
                     pricing={s.pricing} currency={s.currency} improving={improving}
                     lateRequired={market?.late_charges_required ?? false} split={s.split} asked={s.asked} />
      </section>

      <section className="lg:sticky lg:top-6 space-y-3" aria-live="polite">
        <div className="bg-white rounded-xl border border-line p-5">
          <h2 className="text-[13px] font-bold text-ink mb-3">What the client sees</h2>
          {s.before && (
            <p className="text-[12.5px] text-muted mb-3">
              Now: {headline(s.before).label} {headline(s.before).value} on {money(s.before.amount_offered, s.currency)}
            </p>
          )}
          {'missing' in now ? <p className="text-[13px] text-muted">{now.missing}</p>
            : quote.isError ? <p className="text-[13px] text-bad">{quote.error.message}</p>
            : !quote.data?.terms ? <p className="text-[13px] text-muted">{quote.isFetching ? 'Working it out…' : 'No figures yet.'}</p>
            : (
              <div className={fresh ? '' : 'opacity-50 transition-opacity'}>
                <ClientView terms={quote.data.terms} rate={(settled ?? now.terms).rate} rateType={(settled ?? now.terms).rate_type}
                            amount={(settled ?? now.terms).amount_offered} term={(settled ?? now.terms).term_months}
                            pricing={s.pricing} currency={s.currency} acceptBy={quote.data.accept_by}
                            conditions={form.conditions.trim() || s.before?.conditions_text}
                            asked={s.asked} counterReason={form.counterReason.trim() || s.before?.counter_reason} />
              </div>
            )}
        </div>
        {fresh && quote.data!.repayment_share != null && (
          <p className="text-[13px] text-muted">
            With this offer, all repayments take <strong className="font-semibold text-ink">{formatRate(quote.data!.repayment_share)}</strong> of the client’s income. Only you see this.
          </p>
        )}
        {fresh && !improving && quote.data!.eligible && (
          <CounterOffer found={quote.data!.eligible} amount={terms!.amount_offered} currency={s.currency}
                        onUse={s.split.length ? undefined : (amount, reason) => setForm((f) => ({ ...f, amount: String(amount), counterReason: f.counterReason.trim() || reason }))} />
        )}
        {fresh && problem && <InlineAlert variant="error">{problem}</InlineAlert>}
        {fresh && !problem && quote.data!.warnings.map((w) => <InlineAlert key={w} variant="warning">{w}</InlineAlert>)}
        {send.isError && <InlineAlert variant="error" onDismiss={send.reset}>{send.error.message}</InlineAlert>}
        <Btn className="w-full justify-center" disabled={!fresh || !!problem} loading={send.isPending}
             onClick={() => terms && send.mutate(terms, { onSuccess: setDone })}>
          {improving ? 'Send better terms' : 'Send offer'}
        </Btn>
        <p className={`text-[13px] text-center ${left.urgent ? 'text-bad font-semibold' : 'text-muted'}`}>
          Bidding closes {dateTime(s.closes)} · {left.text}
        </p>
        {improving && market && (
          <p className="text-[13px] text-muted text-center">
            {market.max_improvements === 1 ? 'You can improve an offer once' : `You can improve an offer ${market.max_improvements} times`}, and only in the client’s favour.
          </p>
        )}
      </section>
    </div>
  )
}

export default function PriceOffer() {
  const { requestId, bidId } = useParams()
  const ws = useWorkspace()
  const bid = useBid(bidId)
  const navigate = useNavigate()
  const request = ws.data?.to_price.find((r) => r.request_id === requestId)
  const notMine = request?.department?.can_offer === false
  const basket = request?.product_code === 'mixed_portfolio'
  const { data: open = [], isLoading: openLoading } = useMarketplace(undefined, { enabled: basket })
  const loading = ws.isLoading || (!!bidId && bid.isLoading) || (basket && openLoading)

  let subject: Subject | null = null
  if (bidId && bid.data?.can.improve) {
    const b = bid.data
    subject = {
      target: { bid_id: b.id }, title: `Improve your offer`, currency: b.currency, pricing: b.pricing, closes: b.bid_window_closes_at,
      summary: `${b.product_label} · client asked for ${money(b.requested_amount, b.currency)} over ${b.requested_term_months} months`,
      productId: (b as Bid & { product_id?: string }).product_id, start: formFromBid(b), before: b, split: [], asked: Number(b.requested_amount),
    }
  } else if (request?.licensed && ws.data && !notMine) {
    const cap = request.max_rate ? Number(request.max_rate) : null
    const allocations = (open.find((o) => o.id === request.request_id)?.allocations ?? [])
    const start = startForm(request, ws.data.market?.default_validity_days ?? 30)
    if (ws.data.market?.reference_required) start.mode = 'reference'
    start.split = Object.fromEntries(allocations.map((a) => [a.product_type, { amount: a.amount != null ? String(a.amount) : '', rate: '' }]))
    subject = {
      target: { request_id: request.request_id }, title: 'Price an offer', currency: request.currency, pricing: request.pricing,
      closes: request.bid_window_closes_at, productCode: request.product_code, start, split: allocations, asked: Number(request.amount),
      summary: [
        request.product_label, `client asked for ${money(request.amount, request.currency)} over ${request.term_months} months`,
        cap ? `at most ${formatRate(cap > 1 ? cap / 100 : cap)}` : null,
        shownTier(request) ? `tier: ${shownTier(request)}` : null,
      ].filter(Boolean).join(' · '),
    }
  }

  return (
    <PageFrame>
      <Link to={bidId ? `/bids/${bidId}` : '/bids?stage=to_price'} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted hover:text-ink mb-3">
        <ArrowLeft className="w-4 h-4" aria-hidden /> {bidId ? 'Back to the offer' : 'Back to Bids'}
      </Link>
      {loading ? <SkeletonCard /> : subject ? (
        <>
          <h1 className="font-display font-bold text-[24px] text-ink">{subject.title}</h1>
          <p className="text-[13.5px] text-muted mt-1 mb-5">{subject.summary}</p>
          {request?.department && !bidId && <div className="mb-5"><RequestDepartment requestId={request.request_id} onGone={() => navigate('/bids?stage=to_price')} /></div>}
          <Editor key={requestId ?? bidId} s={subject} market={ws.data?.market ?? null} />
        </>
      ) : request?.licensed && notMine ? (
        <div className="space-y-4">
          <InlineAlert variant="info">{request.department!.owner ? `${request.department!.owner} has this request` : 'Nobody has this request yet'}, and in {request.department!.name} only that person or the head makes the offer.</InlineAlert>
          <RequestDepartment requestId={request.request_id} />
        </div>
      ) : (
        <EmptyState icon={FileText}
          title={bidId ? 'This offer can’t be improved' : request ? 'Your bank isn’t licensed for this product' : 'This request isn’t waiting for a price'}
          description={bidId ? 'Bidding has closed, or it was already improved.' : request ? 'Ask Ficium to switch it on for your bank.' : 'It may have closed, or your bank already made an offer.'}
          action={<Link to="/bids" className="text-[13px] font-semibold text-ficium hover:underline">Go to Bids</Link>} />
      )}
    </PageFrame>
  )
}
