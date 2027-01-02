/** What each stage of the Bids page shows about an offer, and how it can be searched and filtered. */
import { Link } from 'react-router-dom'
import { Btn } from '@/institution/components/primitives'
import { shownTier } from '@/institution/client-tiers/lib/tiers'
import { formatRate } from '@/shared/lib/format'
import { Sub, type Column } from '@/shared/ui/list/DataList'
import { WHY_LOST, answerDay, dateTime, headline, isCounter, money, timeLeft, type Awaiting, type Bid, type ToPrice } from '../lib/bids'

const Left = ({ at }: { at: string | null }) => {
  const t = timeLeft(at)
  return <span className={t.urgent ? 'font-semibold text-red-700' : ''}>{t.text}</span>
}
export const who = (x: { consumer_ref: string | null; client_name?: string | null; joint?: boolean | null }) =>
  (x.client_name ?? (x.consumer_ref ? `Client ${x.consumer_ref}` : 'Client')) + (x.joint && !x.client_name?.includes(' and ') ? ', joint request' : '')
const time = (s: string | null) => (s ? new Date(s).getTime() : null)
const primary = 'inline-flex items-center h-8.5 px-3 rounded-lg bg-ficium hover:bg-ficium-deep text-white text-[13px] font-semibold whitespace-nowrap'

const product = <T extends { product_label: string; consumer_ref: string | null; client_name?: string | null }>(note?: (r: T) => string): Column<T> => ({
  key: 'product', label: 'Offer', sort: (r) => r.product_label,
  cell: (r) => <>{r.product_label}<Sub>{[who(r), note?.(r)].filter(Boolean).join(', ')}</Sub></>,
})

export const TO_PRICE: Column<ToPrice>[] = [
  { ...product<ToPrice>(), label: 'Request' },
  { key: 'amount', label: 'Wants', num: true, sort: (r) => Number(r.amount), cell: (r) => <span className="font-semibold">{money(r.amount, r.currency)}</span> },
  { key: 'term', label: 'Term', num: true, sort: (r) => r.term_months, cell: (r) => `${r.term_months} months` },
  { key: 'cap', label: 'Rate at most', num: true, sort: (r) => (r.max_rate ? Number(r.max_rate) : null), cell: (r) => { const n = r.max_rate ? Number(r.max_rate) : null; return n ? formatRate(n > 1 ? n / 100 : n) : '—' } },
  { key: 'tier', label: 'Client tier', sort: shownTier, cell: (r) => shownTier(r) ?? '—' },
  { key: 'closes', label: 'Closes', sort: (r) => time(r.bid_window_closes_at), cell: (r) => <Left at={r.bid_window_closes_at} /> },
]
export const toPriceAction = (r: ToPrice, canPrice: boolean) => !r.licensed
  ? <span className="text-[13px] text-muted">Not licensed. Ask Ficium to switch it on.</span>
  : r.department?.can_offer === false ? <Link to={`/marketplace?request=${r.request_id}`} className="text-[13px] font-semibold text-ficium hover:underline">See who has it</Link>
  : canPrice ? <Link to={`/bids/new/${r.request_id}`} className={primary}>Price it</Link> : null

const ASK = { 'bid.submit': 'New offer', 'bid.improve': 'Better terms', 'bid.withdraw': 'Withdrawal' } as const
/** The line portal-api adds to a request when the offer is below what the client asked (db/123). */
const ASKED_FOR = 'Counter-offer: client asked for'
const asked = (a: Awaiting, field: string) => a.changes?.find((c) => c.field === field)?.after ?? null
const by = (a: Awaiting) => a.is_mine ? 'You' : a.maker_role.startsWith('autobid') ? 'Autobid' : a.maker_role === 'api_key' ? a.label : a.maker_name ?? 'A colleague'
export const awaitingColumns = (aprLabel: string): Column<Awaiting>[] => [
  product<Awaiting>(),
  { key: 'ask', label: 'What', sort: (a) => ASK[a.category], cell: (a) => <>{ASK[a.category]}{asked(a, 'Reason') && <Sub>{asked(a, 'Reason')}</Sub>}</> },
  { key: 'price', label: aprLabel, num: true, cell: (a) => asked(a, aprLabel) ?? asked(a, 'Interest rate') ?? '—' },
  { key: 'amount', label: 'Amount', num: true, cell: (a) => <>{asked(a, 'Amount offered') ?? '—'}{asked(a, ASKED_FOR) && <Sub>Asked for {asked(a, ASKED_FOR)}</Sub>}</> },
  { key: 'by', label: 'Asked by', sort: by, cell: by },
  { key: 'due', label: 'Decide in', sort: (a) => time(a.decide_by), cell: (a) => <Left at={a.decide_by} /> },
]
export const awaitingAction = (a: Awaiting, canApprove: boolean) => a.is_mine || a.can_decide === false
  ? <span className="text-[13px] text-muted">Someone else approves</span>
  : canApprove ? <Link to="/inbox?section=bids" className={primary}>Review</Link> : null

const price: Column<Bid> = { key: 'price', label: 'Price', num: true, sort: (b) => b.rate, cell: (b) => { const h = headline(b); return <><span className="font-semibold">{h.value}</span><Sub>{h.label}</Sub></> } }
const amount: Column<Bid> = { key: 'amount', label: 'Amount', num: true, sort: (b) => Number(b.amount_offered), cell: (b) => <>{money(b.amount_offered, b.currency)}{isCounter(b) && <Sub>Asked for {money(b.requested_amount, b.currency)}</Sub>}</> }

export const LIVE: Column<Bid>[] = [
  product<Bid>((b) => (b.on_hold ? 'on hold' : b.version > 1 ? 'improved' : '')), price, amount,
  { key: 'left', label: 'Client can accept', sort: (b) => time(b.accept_by), cell: (b) => <Left at={b.accept_by} /> },
  { key: 'improve', label: 'Better terms', sort: (b) => (b.can_improve ? 0 : 1), cell: (b) => (b.can_improve ? 'Can be improved' : '—') },
]
export const WON: Column<Bid>[] = [
  product<Bid>(), price, amount,
  { key: 'answer', label: 'Your answer', sort: (b) => (b.answer ? Infinity : time(b.answer_due_at)),
    cell: (b) => b.answer || !b.answer_due_at ? 'Yes' : <span className="font-semibold text-red-700">Due {answerDay(b.answer_due_at)}</span> },
  { key: 'when', label: 'Accepted', sort: (b) => time(b.updated_at), cell: (b) => dateTime(b.updated_at) },
]
export const LOST: Column<Bid>[] = [
  product<Bid>(), price, amount,
  { key: 'why', label: 'Why', sort: (b) => WHY_LOST[b.closed_reason ?? 'no_decision'].short, cell: (b) => WHY_LOST[b.closed_reason ?? 'no_decision'].short },
  { key: 'when', label: 'Ended', sort: (b) => time(b.updated_at), cell: (b) => dateTime(b.updated_at) },
]
export const ShowOlder = ({ loading, onClick }: { loading: boolean; onClick: () => void }) => (
  <div className="pt-4 text-center"><Btn variant="secondary" size="sm" loading={loading} onClick={onClick}>Show older</Btn></div>
)
