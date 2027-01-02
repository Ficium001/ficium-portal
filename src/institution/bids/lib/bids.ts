/**
 * Bids — data and wording for the whole flow: price → approve → live → won or lost.
 * Everything a client would pay (repayment, fees, APR) is worked out by portal-api
 * (POST /marketplace/quote); nothing here calculates it a second time.
 */
import type { ClientTier } from '@/institution/client-tiers/lib/tiers'
import type { RequestDepartment } from '@/institution/departments/departments'
import type { Fee } from '@/institution/lib/fees'
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { portalApi } from '@/shared/lib/portalApi'
import { formatRate } from '@/shared/lib/format'
import { locale } from '@/shared/lib/market'
import { poll30s } from '@/shared/lib/polling'

// ── Shapes ──────────────────────────────────────────────────────────────────

export type Pricing = 'instalment_loan' | 'revolving' | 'pays_customer'
interface Quote {
  pricing: Pricing
  fees: { label: string; when: 'upfront' | 'monthly'; amount: number }[]
  upfront_fees: number; monthly_fees: number
  monthly_repayment?: number; monthly_total?: number; total_repaid?: number; cost_of_credit?: number; apr?: number
  /** What this country calls the yearly cost with fees, and how it explains it. Set by Ficium. */
  apr_label?: string; apr_note?: string
}
export interface FeeStructure {
  fees?: Fee[]
  reference?: { code: string; label?: string; rate_pct?: number; margin_pct: number }
  late_charges?: string
  quote?: Quote
}
export interface Terms {
  rate: number; rate_type: 'fixed' | 'variable'; amount_offered: number; term_months: number
  rate_valid_days?: number; fee_structure?: FeeStructure; conditions?: string
  /** Why the amount is lower than the client asked. The client reads it. */
  counter_reason?: string
  allocations?: { product_type: string; amount_offered: number; rate?: number; term_months?: number }[]
}
/** The most this client qualifies for, when that is less than they asked. amount null: no amount fits. */
export interface Eligible { amount: number | null; limited_by: 'income' | 'product'; share: number | null; asked_share: number | null }
export interface QuoteResult {
  problem: string | null; warnings: string[]; terms: FeeStructure | null; accept_by: string | null; eligible?: Eligible | null
  /** Share of the client's income all repayments take with this offer, interest and monthly fees included. */
  repayment_share?: number | null
}

export type ClosedReason = 'another_offer' | 'withdrawn' | 'lapsed' | 'client_cancelled' | 'no_decision' | 'bank_declined' | 'client_withdrew'

/** Why a bank can't lend to a client who accepted. The client reads these words. */
export const ANSWER_REASONS = [
  ['repayments_too_high', 'Repayments too high for the income'],
  ['information_unconfirmed', 'We couldn’t confirm the information'],
  ['repayment_history', 'Repayment history'],
  ['client_unreachable', 'We couldn’t reach the client'],
  ['other', 'Another reason'],
] as const
export type AnswerReason = (typeof ANSWER_REASONS)[number][0]
export type Answer = { answer: 'confirmed' } | { answer: 'declined'; reason: AnswerReason }
export interface Bid {
  id: string; request_id: string; status: string; consumer_ref: string | null; client_name?: string | null; joint?: boolean | null
  product_label: string; pricing: Pricing; currency: string
  rate: number; rate_type: 'fixed' | 'variable'; amount_offered: number; term_months: number
  rate_valid_days: number | null; fee_structure: FeeStructure; conditions_text: string | null; counter_reason?: string | null
  requested_amount: number; requested_term_months: number
  submitted_at: string; submitted_via: string; accept_by: string | null; bid_window_closes_at: string; updated_at: string
  version: number; can_improve: boolean; closed_reason: ClosedReason | null; withdraw_reason: string | null
  pipeline_id: string | null; identity_disclosed: boolean; disclosure: 'named' | 'anonymous'
  /** The client took another bank's offer and waits for its answer: this one can still be accepted. */
  on_hold: boolean
  /** After the client accepts: by when this bank says yes or no, and what it said. */
  answer_due_at: string | null; answer: 'confirmed' | 'declined' | 'withdrawn' | null; answer_reason: AnswerReason | null
  money: 'arrived' | 'not_yet' | 'different' | null; money_amount: number | null
  section_name?: string | null; looked_after_by?: string | null
}
export interface ToPrice {
  request_id: string; consumer_ref: string | null; client_name?: string | null; /** Several people ask together. */ joint?: boolean; product_code: string; product_label: string; pricing: Pricing
  amount: number; currency: string; term_months: number; max_rate: string | null
  ficium_risk_tier: string | null; client_tier?: ClientTier | null; department?: RequestDepartment | null; bid_window_closes_at: string; licensed: boolean
}
interface Change { field: string; before: string | null; after: string | null }
export interface Awaiting {
  action_id: string; category: 'bid.submit' | 'bid.improve' | 'bid.withdraw'; label: string
  changes: Change[] | null; created_at: string; decide_by: string; maker_name: string | null; maker_role: string
  is_mine: boolean; /** False: my own, or another department decides on it. */ can_decide?: boolean; request_id: string; bid_id: string | null; consumer_ref: string | null; client_name?: string | null; product_label: string
}
export interface Market {
  country: string; country_name: string; currency: string; status: 'draft' | 'live' | null
  acceptance_days: number; max_improvements: number; default_validity_days: number; max_validity_days: number
  apr_label?: string
  disclosure: 'bank_choice' | 'named_only'; late_charges_required: boolean; reference_required: boolean
}
export interface Workspace {
  market: Market | null
  can: { price: boolean; withdraw: boolean; approve: boolean }
  counts: Record<Stage, number>
  win_rate_pct: number | null
  to_price: ToPrice[]; awaiting: Awaiting[]; live: Bid[]; won: Bid[]; lost: Bid[]
}
export interface TimelineItem { at: string | null; kind: string; text: string; note: string | null; changes?: Change[] | null }
export interface BidDetail extends Bid {
  versions: { version: number; rate: number; amount_offered: number; fee_structure: FeeStructure; expires_at: string | null; created_at: string }[]
  allocations: { product_label: string; amount_offered: number; rate: number | null; term_months: number | null }[]
  benefits: { title: string; value_display: string | null; is_guaranteed: boolean }[]
  timeline: TimelineItem[]
  waiting: 'bid.submit' | 'bid.improve' | 'bid.withdraw' | null
  can: { improve: boolean; withdraw: boolean; answer: boolean }
}
export interface SendResult { action_id: string; status: 'live' | 'pending_approval'; bid_id: string | null }

export const STAGES = ['to_price', 'awaiting', 'live', 'won', 'lost'] as const
export type Stage = (typeof STAGES)[number]
export const STAGE_LABEL: Record<Stage, string> = {
  to_price: 'To price', awaiting: 'Awaiting approval', live: 'Live', won: 'Won', lost: 'Lost',
}
const HISTORY_PAGE = 25

/** An offer below what the client asked for. */
export const isCounter = (b: Pick<Bid, 'amount_offered' | 'requested_amount'>) => Number(b.amount_offered) < Number(b.requested_amount)

// ── Data ────────────────────────────────────────────────────────────────────

const WS = ['my-bids', 'workspace'] as const // under my-bids so every bid change refreshes it

export const useWorkspace = () => useQuery<Workspace>({
  queryKey: WS, queryFn: () => portalApi.get('/marketplace/workspace'), refetchInterval: poll30s,
})

/** Older won or lost offers than the workspace carries. Nothing is fetched until asked for. */
export const useHistory = (stage: 'won' | 'lost') => useInfiniteQuery<Bid[]>({
  queryKey: ['my-bids', 'history', stage],
  queryFn: ({ pageParam }) => portalApi.get(`/marketplace/workspace/history?stage=${stage}&offset=${Number(pageParam)}`),
  initialPageParam: HISTORY_PAGE,
  getNextPageParam: (page, _all, offset) => (page.length === HISTORY_PAGE ? Number(offset) + HISTORY_PAGE : undefined),
  enabled: false,
})

export const useBid = (id: string | undefined) => useQuery<BidDetail>({
  queryKey: ['my-bids', 'detail', id], queryFn: () => portalApi.get(`/marketplace/bids/${id}`), enabled: !!id,
})

export type Target = { request_id: string } | { bid_id: string }
export const useQuote = (target: Target, terms: Terms | null) => useQuery<QuoteResult>({
  queryKey: ['bid-quote', target, terms],
  queryFn: () => portalApi.post('/marketplace/quote', { ...terms, ...target }),
  enabled: terms !== null, placeholderData: keepPreviousData, staleTime: 15_000, retry: false,
})

export function useSendOffer(target: Target) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (t: Terms) => 'bid_id' in target
      ? portalApi.post<SendResult>(`/marketplace/bids/${target.bid_id}/improve`, {
          rate: t.rate, amount_offered: t.amount_offered, rate_valid_days: t.rate_valid_days,
          fee_structure: { fees: t.fee_structure?.fees ?? [], reference: t.fee_structure?.reference },
        })
      : portalApi.post<SendResult>('/marketplace/bids', { ...t, ...target }),
    onSuccess: () => Promise.all([['my-bids'], ['marketplace'], ['pending-actions'], ['portal-badges']]
      .map((queryKey) => qc.invalidateQueries({ queryKey }))),
  })
}

/** Will the bank lend to the client who accepted? Said once. */
export function useAnswer(bidId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (a: Answer) => portalApi.post(`/marketplace/bids/${bidId}/answer`, a),
    onSuccess: () => {
      qc.removeQueries({ queryKey: ['bid-reveal', bidId] }) // after a no, the client's details are gone here too
      return Promise.all([['my-bids'], ['marketplace'], ['pipelines'], ['portal-badges']].map((queryKey) => qc.invalidateQueries({ queryKey })))
    },
  })
}

export interface LimitRow {
  product_id: string; enabled: boolean; min_rate: number | null; max_rate: number | null; min_amount: number | null
  max_amount: number | null; min_term_months: number | null; max_term_months: number | null
}
export const useLimits = () => useQuery<LimitRow[]>({
  queryKey: ['product-limits'], queryFn: () => portalApi.get('/institution/product-limits'), staleTime: 60_000,
})
export interface ReferenceRate { code: string; label: string; rate_pct: number | string; is_active: boolean }
export const useReferences = () => useQuery<ReferenceRate[]>({
  queryKey: ['reference-rates'], queryFn: () => portalApi.get('/institution/reference-rates'), staleTime: 60_000,
})

// ── Words ───────────────────────────────────────────────────────────────────

export const WHY_LOST: Record<ClosedReason, { short: string; help: string }> = {
  another_offer:    { short: 'Client chose another offer', help: 'Compare your price with the market range on Marketplace before the next one.' },
  withdrawn:        { short: 'You withdrew it', help: 'Your bank took this offer back.' },
  lapsed:           { short: 'Your offer ran out', help: 'It reached its end date before the client chose. A longer validity keeps you in the running.' },
  client_cancelled: { short: 'Client cancelled the request', help: 'Nobody won this one.' },
  bank_declined:    { short: 'You said no', help: 'The client accepted, and your bank could not go ahead. Their details are no longer here.' },
  client_withdrew:  { short: 'Client changed their mind', help: 'They accepted, then left before signing. Their details are no longer here.' },
  no_decision:      { short: 'Client did not choose', help: 'The time to accept passed with no offer accepted.' },
}

/** Whole amounts plainly, anything else to the cent. */
export function money(v: number | null | undefined, ccy: string): string {
  if (v == null) return '—'
  const n = Math.round(Number(v) * 100) / 100
  return `${ccy} ${n.toLocaleString(locale(), { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`
}

export const dateTime = (s: string) => new Date(s).toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' })

/** The date a client was given for the bank's answer, always in the bank's own market: "Mon 11 Jan". */
export const answerDay = (s: string) => new Date(s).toLocaleDateString('en-GB', { timeZone: 'Indian/Mauritius', weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '')

/** "2 days left", "5 h left", "Closed". */
export function timeLeft(iso: string | null, now = Date.now()): { text: string; urgent: boolean } {
  if (!iso) return { text: 'No end date', urgent: false }
  const min = Math.floor((new Date(iso).getTime() - now) / 60_000)
  if (min <= 0) return { text: 'Closed', urgent: true }
  if (min < 60) return { text: `${min} min left`, urgent: true }
  const h = Math.floor(min / 60)
  if (h < 48) return { text: `${h} h left`, urgent: h < 24 }
  return { text: `${Math.floor(h / 24)} days left`, urgent: false }
}

/** The one figure a client compares: APR for a loan, otherwise the rate. */
export function headline(b: { rate: number; pricing: Pricing; fee_structure: FeeStructure }): { label: string; value: string } {
  const apr = b.fee_structure?.quote?.apr
  return b.pricing === 'instalment_loan' && apr != null
    ? { label: b.fee_structure.quote?.apr_label ?? 'APR', value: formatRate(apr) }
    : { label: b.pricing === 'pays_customer' ? 'Rate paid' : 'Interest rate', value: formatRate(b.rate) }
}
