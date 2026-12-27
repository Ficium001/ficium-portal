/** The fields of an offer. Improving one locks what the client already saw and may not get worse. */
import { FeeEditor } from '@/institution/components/FeeEditor'
import { FormField, inputCls } from '@/institution/components/primitives'
import { formatRate } from '@/shared/lib/format'
import { currency as homeCurrency } from '@/shared/lib/market'
import { money, type LimitRow, type Pricing, type ReferenceRate } from '../lib/bids'
import { ratePct, typedAmount, type OfferForm } from '../lib/form'

const range = (lo: string | null, hi: string | null) => (lo && hi ? `${lo} to ${hi}` : lo ? `from ${lo}` : hi ? `up to ${hi}` : null)

/** The bank's limits are in its own currency, whatever the client asked in. */
function Limits({ limits }: { limits: LimitRow | undefined }) {
  if (!limits) return null
  const currency = homeCurrency()
  const parts = [
    range(limits.min_rate != null ? formatRate(limits.min_rate) : null, limits.max_rate != null ? formatRate(limits.max_rate) : null),
    range(limits.min_amount != null ? money(limits.min_amount, currency) : null, limits.max_amount != null ? money(limits.max_amount, currency) : null),
    range(limits.min_term_months != null ? String(limits.min_term_months) : null, limits.max_term_months != null ? `${limits.max_term_months} months` : null),
  ].filter(Boolean)
  return parts.length ? <p className="text-[13px] text-muted">Your bank’s limits: {parts.join(' · ')}</p> : null
}

export function OfferFields({ form, set, refs, limits, pricing, currency, improving, lateRequired, split, asked }: {
  form: OfferForm; set: (p: Partial<OfferForm>) => void
  refs: ReferenceRate[]; limits: LimitRow | undefined
  pricing: Pricing; currency: string; improving: boolean; lateRequired: boolean
  split: { product_type: string; product_label: string }[]
  /** What the client asked for. */
  asked: number
}) {
  const active = refs.filter((r) => r.is_active)
  const amount = typedAmount(form)
  const loan = pricing !== 'pays_customer'
  const total = ratePct(form, Object.fromEntries(active.map((r) => [r.code, Number(r.rate_pct)])))
  const radio = (on: boolean) => `flex-1 text-[12.5px] font-semibold px-3 py-2 rounded-lg transition-colors ${on ? 'bg-white text-ink ' : 'text-muted hover:text-ink'}`
  return (
    <div className="space-y-5">
      <Limits limits={limits} />

      <fieldset className="space-y-3">
        <legend className="text-[13px] font-semibold text-ink mb-1.5">{loan ? 'Interest rate' : 'Rate you pay the client'}</legend>
        {active.length > 0 && (
          <div className="flex gap-1 bg-ink/5 rounded-xl p-1" role="radiogroup" aria-label="How to set the rate">
            <button type="button" role="radio" aria-checked={form.mode === 'rate'} className={radio(form.mode === 'rate')} onClick={() => set({ mode: 'rate' })}>Enter a rate</button>
            <button type="button" role="radio" aria-checked={form.mode === 'reference'} className={radio(form.mode === 'reference')}
                    onClick={() => set({ mode: 'reference', reference: form.reference || active[0]!.code })}>Reference + margin</button>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {form.mode === 'rate' ? (
            <FormField label="Rate, % a year" required>
              <input className={inputCls} inputMode="decimal" placeholder="8.75" value={form.rate} onChange={(e) => set({ rate: e.target.value })} aria-label="Rate, % a year" />
            </FormField>
          ) : (
            <>
              <FormField label="Reference rate" required>
                <select className={inputCls} value={form.reference} onChange={(e) => set({ reference: e.target.value })} aria-label="Reference rate">
                  {active.map((r) => <option key={r.code} value={r.code}>{r.label} ({Number(r.rate_pct)}%)</option>)}
                </select>
              </FormField>
              <FormField label="Your margin, %" required hint={total != null ? `Client’s rate: ${total}%` : undefined}>
                <input className={inputCls} inputMode="decimal" placeholder="1.5" value={form.margin} onChange={(e) => set({ margin: e.target.value })} aria-label="Your margin, %" />
              </FormField>
            </>
          )}
          {!improving && (
            <FormField label="Fixed or variable">
              <select className={inputCls} value={form.rateType} onChange={(e) => set({ rateType: e.target.value as OfferForm['rateType'] })} aria-label="Fixed or variable">
                <option value="fixed">Fixed for the whole term</option>
                <option value="variable">Variable</option>
              </select>
            </FormField>
          )}
        </div>
      </fieldset>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <FormField label={`Amount (${currency})`} required>
          <input className={inputCls} inputMode="decimal" value={form.amount} onChange={(e) => set({ amount: e.target.value })} aria-label="Amount" />
        </FormField>
        <FormField label="Term, months" required>
          <input className={`${inputCls} disabled:bg-ink/4 disabled:text-muted`} inputMode="numeric" value={form.term} disabled={improving} onChange={(e) => set({ term: e.target.value })} aria-label="Term, months" />
        </FormField>
        <FormField label={improving ? 'Extend by, days from now' : 'Valid for, days'} hint={improving ? 'Leave empty to keep the end date' : undefined}>
          <input className={inputCls} inputMode="numeric" value={form.validity} onChange={(e) => set({ validity: e.target.value })} aria-label="Valid for, days" />
        </FormField>
      </div>

      {!improving && amount !== null && amount > 0 && amount < asked && (
        <FormField label="Why you offer less" hint="The client reads this with your offer.">
          <input className={inputCls} maxLength={300} placeholder="This is the most we can lend on your income" value={form.counterReason}
                 onChange={(e) => set({ counterReason: e.target.value })} aria-label="Why you offer less" />
        </FormField>
      )}

      {split.length > 0 && (
        <fieldset>
          <legend className="text-[13px] font-semibold text-ink mb-1.5">Split by product</legend>
          <div className="space-y-2">
            {split.map((s) => {
              const v = form.split[s.product_type] ?? { amount: '', rate: '' }
              const put = (p: Partial<typeof v>) => set({ split: { ...form.split, [s.product_type]: { ...v, ...p } } })
              return (
                <div key={s.product_type} className="grid grid-cols-[1fr_1fr_5rem] gap-2 items-center">
                  <span className="text-[13px] font-medium text-ink">{s.product_label}</span>
                  <input className={`${inputCls} px-3 py-2`} inputMode="decimal" aria-label={`${s.product_label} amount`} placeholder="Amount" value={v.amount} onChange={(e) => put({ amount: e.target.value })} />
                  <input className={`${inputCls} px-3 py-2`} inputMode="decimal" aria-label={`${s.product_label} rate %`} placeholder="Rate %" value={v.rate} onChange={(e) => put({ rate: e.target.value })} />
                </div>
              )
            })}
          </div>
        </fieldset>
      )}

      <fieldset>
        <legend className="text-[13px] font-semibold text-ink mb-1">Fees</legend>
        <p className="text-[13px] text-muted mb-2">{loan ? 'State every fee. The client sees them, and they count in the yearly cost.' : 'State every fee. The client sees them.'}</p>
        <FeeEditor fees={form.fees} onChange={(fees) => set({ fees })} currency={currency} />
      </fieldset>

      {!improving && (
        <>
          {loan && (
            <FormField label="What late payment costs" required={lateRequired}>
              <input className={inputCls} maxLength={500} placeholder="2% a year on the late amount" value={form.late} onChange={(e) => set({ late: e.target.value })} aria-label="What late payment costs" />
            </FormField>
          )}
          <FormField label="Conditions for the client">
            <textarea className={`${inputCls} resize-none`} rows={3} maxLength={2000} placeholder="Life cover needed" value={form.conditions} onChange={(e) => set({ conditions: e.target.value })} aria-label="Conditions for the client" />
          </FormField>
        </>
      )}
    </div>
  )
}
