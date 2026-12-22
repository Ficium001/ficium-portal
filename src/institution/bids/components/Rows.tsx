/** One line per item in each stage of the Bids page. The whole line opens it. */
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ChevronRight } from 'lucide-react'
import { formatRate } from '@/shared/lib/format'
import { WHY_LOST, dateTime, headline, money, timeLeft, type Awaiting, type Bid, type ToPrice } from '../lib/bids'

function Row({ to, main, sub, figures, end }: { to?: string; main: ReactNode; sub: ReactNode; figures: { label: string; value: ReactNode }[]; end?: ReactNode }) {
  const body = (
    <>
      <div className="min-w-0 flex-1 basis-52">
        <div className="text-[14px] font-semibold text-ink">{main}</div>
        <div className="text-[12.5px] text-muted mt-0.5">{sub}</div>
      </div>
      <dl className="flex flex-wrap gap-x-6 gap-y-2 basis-72 grow sm:justify-end">
        {figures.map((f) => (
          <div key={f.label} className="sm:text-right">
            <dt className="text-[11px] text-muted">{f.label}</dt>
            <dd className="text-[13.5px] font-semibold text-ink tabular-nums">{f.value}</dd>
          </div>
        ))}
      </dl>
      <div className="shrink-0 ml-auto flex items-center gap-2">{end}{to && <ChevronRight className="w-4 h-4 text-muted" aria-hidden />}</div>
    </>
  )
  const cls = 'flex flex-wrap items-center gap-x-5 gap-y-3 px-4 sm:px-5 py-4'
  return (
    <li className="border-b border-ink/6 last:border-0">
      {to ? <Link to={to} className={`${cls} hover:bg-cream/60 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ficium`}>{body}</Link>
          : <div className={cls}>{body}</div>}
    </li>
  )
}

const Left = ({ at }: { at: string | null }) => {
  const t = timeLeft(at)
  return <span className={t.urgent ? 'text-bad' : ''}>{t.text}</span>
}
const who = (x: { consumer_ref: string | null; client_name?: string | null }) =>
  x.client_name ?? (x.consumer_ref ? `Client ${x.consumer_ref}` : 'Client')

export function ToPriceRow({ r, canPrice }: { r: ToPrice; canPrice: boolean }) {
  const cap = r.max_rate ? Number(r.max_rate) : null
  return (
    <Row main={r.product_label}
         sub={<>{who(r)}{r.ficium_risk_tier ? ` · tier ${r.ficium_risk_tier}` : ''}{cap ? ` · at most ${formatRate(cap > 1 ? cap / 100 : cap)}` : ''}</>}
         figures={[{ label: 'Wants', value: money(r.amount, r.currency) }, { label: 'Term', value: `${r.term_months} months` }, { label: 'Closes', value: <Left at={r.bid_window_closes_at} /> }]}
         end={!r.licensed ? <span className="text-[12px] text-muted max-w-40">Not licensed. Ask Ficium to switch it on.</span>
           : canPrice ? <Link to={`/bids/new/${r.request_id}`} className="inline-flex items-center gap-1.5 bg-ficium text-white text-[13px] font-semibold px-4 py-2 rounded-xl hover:bg-ficium-deep">Price it <ArrowRight className="w-3.5 h-3.5" aria-hidden /></Link>
           : null} />
  )
}

const ASK = { 'bid.submit': 'New offer', 'bid.improve': 'Better terms', 'bid.withdraw': 'Withdrawal' } as const
export function AwaitingRow({ a, canApprove, aprLabel }: { a: Awaiting; canApprove: boolean; aprLabel: string }) {
  const pick = (f: string) => a.changes?.find((c) => c.field === f)?.after
  const figures = [
    { label: aprLabel, value: pick(aprLabel) }, { label: 'Interest rate', value: pick('Interest rate') },
    { label: 'Amount', value: pick('Amount offered') }, { label: 'Reason', value: pick('Reason') },
    { label: 'Decide in', value: <Left at={a.decide_by} /> },
  ].filter((f) => f.value)
  const by = a.maker_role.startsWith('autobid') ? 'Autobid' : a.maker_role === 'api_key' ? a.label : a.maker_name ?? 'a colleague'
  return (
    <Row main={`${ASK[a.category]}: ${a.product_label}`} sub={`${who(a)} · asked by ${a.is_mine ? 'you' : by}`} figures={figures}
         end={a.is_mine ? <span className="text-[12px] text-muted">Someone else approves</span>
           : canApprove ? <Link to="/inbox?section=bids" className="inline-flex items-center gap-1.5 bg-ficium text-white text-[13px] font-semibold px-4 py-2 rounded-xl hover:bg-ficium-deep">Review</Link> : null} />
  )
}

export function LiveRow({ b }: { b: Bid }) {
  const h = headline(b)
  return (
    <Row to={`/bids/${b.id}`} main={b.product_label}
         sub={<>{who(b)}{b.version > 1 ? ' · improved' : ''}{b.can_improve ? ' · can be improved' : ''}</>}
         figures={[{ label: h.label, value: h.value }, { label: 'Amount', value: money(b.amount_offered, b.currency) }, { label: 'Client can accept', value: <Left at={b.accept_by} /> }]} />
  )
}

export function WonRow({ b, canOpenDeal }: { b: Bid; canOpenDeal: boolean }) {
  const h = headline(b)
  const deal = canOpenDeal && b.pipeline_id
  return (
    <Row to={deal ? `/deals/${b.pipeline_id}` : `/bids/${b.id}`} main={b.product_label} sub={`${who(b)} · accepted ${dateTime(b.updated_at)}`}
         figures={[{ label: h.label, value: h.value }, { label: 'Amount', value: money(b.amount_offered, b.currency) }]}
         end={<span className="text-[12.5px] font-semibold text-ficium">{deal ? 'Open the deal' : 'See the client'}</span>} />
  )
}

export function LostRow({ b }: { b: Bid }) {
  const h = headline(b)
  return (
    <Row to={`/bids/${b.id}`} main={b.product_label}
         sub={<>{who(b)} · {WHY_LOST[b.closed_reason ?? 'no_decision'].short}</>}
         figures={[{ label: h.label, value: h.value }, { label: 'Amount', value: money(b.amount_offered, b.currency) }]} />
  )
}
