/** What the client sees for an offer: the figures they compare, in the order they matter. */
import type { ReactNode } from 'react'
import { formatRate } from '@/shared/lib/format'
import { dateTime, money, type FeeStructure, type Pricing } from '../lib/bids'

function Line({ label, children, strong }: { label: string; children: ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 border-b border-ink/6 last:border-0">
      <dt className="shrink-0 text-[12.5px] text-muted">{label}</dt>
      <dd className={`text-right tabular-nums ${strong ? 'text-[15px] font-bold text-ink' : 'text-[13px] font-semibold text-ink'}`}>{children}</dd>
    </div>
  )
}

export function ClientView({ terms, rate, rateType, amount, term, pricing, currency, acceptBy, conditions, lender, asked, counterReason }: {
  terms: FeeStructure; rate: number; rateType: string; amount: number; term: number
  pricing: Pricing; currency: string; acceptBy: string | null; conditions?: string | null; lender?: string
  /** What the client asked for; a lower amount reads as a counter-offer. */
  asked?: number; counterReason?: string | null
}) {
  const q = terms.quote
  const loan = pricing === 'instalment_loan' && q
  return (
    <div>
      {lender && <div className="text-[13px] font-semibold text-ink mb-2">{lender}</div>}
      {loan && (
        <div className="grid grid-cols-2 gap-3 mb-3">
          <div className="rounded-xl bg-ficium/5 p-3">
            <div className="text-[13px] text-muted">{q.apr_label ?? 'APR'}, fees included</div>
            <div className="text-[24px] font-display font-bold text-ficium leading-tight tabular-nums">{q.apr != null ? formatRate(q.apr) : '—'}</div>
          </div>
          <div className="rounded-xl bg-ficium/5 p-3">
            <div className="text-[13px] text-muted">Each month</div>
            <div className="text-[18px] font-display font-bold text-ink leading-tight mt-1 tabular-nums break-words">{money(q.monthly_total, currency)}</div>
          </div>
        </div>
      )}
      {loan && q.apr_note && <p className="text-[13px] text-muted mb-2">{q.apr_label ?? 'APR'}: {q.apr_note}</p>}
      <dl>
        <Line label={pricing === 'pays_customer' ? 'Rate paid to the client' : 'Interest rate'} strong={!loan}>
          {formatRate(rate)} {rateType}
        </Line>
        {terms.reference && (
          <Line label="Follows">{terms.reference.label ?? terms.reference.code} {terms.reference.margin_pct >= 0 ? '+' : '−'} {Math.abs(terms.reference.margin_pct)}%</Line>
        )}
        <Line label="Amount">
          {money(amount, currency)}
          {asked !== undefined && amount < asked && <div className="text-[12.5px] font-normal text-muted">{money(asked - amount, currency)} less than the client asked</div>}
        </Line>
        {asked !== undefined && amount < asked && counterReason && <Line label="Why less">{counterReason}</Line>}
        <Line label="Term">{term} months</Line>
        {q?.fees.map((f, i) => (
          <Line key={i} label={f.label}>{money(f.amount, currency)}{f.when === 'monthly' ? ' a month' : ''}</Line>
        ))}
        {q && q.fees.length === 0 && pricing !== 'pays_customer' && <Line label="Fees">None</Line>}
        {loan && <Line label="Total cost of the loan">{money(q.cost_of_credit, currency)}</Line>}
        {loan && <Line label="Total repaid">{money(q.total_repaid, currency)}</Line>}
        {terms.late_charges && <Line label="Late payment">{terms.late_charges}</Line>}
        {acceptBy && <Line label="Accept by">{dateTime(acceptBy)}</Line>}
      </dl>
      {conditions && <p className="mt-2 text-[12.5px] text-ink/80 whitespace-pre-line"><span className="text-muted">Conditions: </span>{conditions}</p>}
    </div>
  )
}
