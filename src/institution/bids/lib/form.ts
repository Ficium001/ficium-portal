/** The offer form's state (what the person typed) and its translation to terms (what is sent). */
import type { Bid, Fee, Pricing, Terms, ToPrice } from './bids'

export interface FeeRow { id: number; label: string; type: Fee['type']; value: string; when: Fee['when'] }
export interface OfferForm {
  mode: 'rate' | 'reference'
  rate: string; reference: string; margin: string
  rateType: 'fixed' | 'variable'
  amount: string; term: string; validity: string
  fees: FeeRow[]; late: string; conditions: string; counterReason: string
  split: Record<string, { amount: string; rate: string }>
}

/** Percent typed by a person → fraction stored, without binary dust (8.125 → 0.08125). */
const toFraction = (pct: number): number => Math.round(pct * 1e4) / 1e6
const trim = (n: number) => String(Math.round(n * 1e6) / 1e6)

const blank = { mode: 'rate', rate: '', reference: '', margin: '', rateType: 'fixed', fees: [], late: '', conditions: '', counterReason: '', split: {} } as const

export function startForm(r: Pick<ToPrice, 'amount' | 'term_months'>, validity: number): OfferForm {
  return { ...blank, fees: [], split: {}, amount: trim(Number(r.amount)), term: String(r.term_months), validity: String(validity) }
}

export function formFromBid(b: Bid): OfferForm {
  const fs = b.fee_structure
  return {
    ...blank, split: {},
    mode: fs.reference ? 'reference' : 'rate',
    rate: trim(Number(b.rate) * 100),
    reference: fs.reference?.code ?? '', margin: fs.reference ? String(fs.reference.margin_pct) : '',
    rateType: b.rate_type, amount: trim(Number(b.amount_offered)), term: String(b.term_months), validity: '',
    fees: (fs.fees ?? []).map((f, i) => ({ id: i, label: f.label, type: f.type, value: String(f.value), when: f.when })),
    late: fs.late_charges ?? '', conditions: b.conditions_text ?? '',
  }
}

const num = (s: string): number | null => {
  const n = Number(s.replace(/[\s,]/g, ''))
  return s.trim() === '' || !Number.isFinite(n) ? null : n
}

/** The rate in percent the form currently means, or null while it is incomplete. */
export function ratePct(f: OfferForm, refs: Record<string, number>): number | null {
  if (f.mode === 'rate') return num(f.rate)
  const base = refs[f.reference]; const margin = num(f.margin)
  return base === undefined || margin === null ? null : Math.round((base + margin) * 1e4) / 1e4
}

/** The amount typed, or null while it is not a number. */
export const typedAmount = (f: OfferForm): number | null => num(f.amount)

/** Terms ready to quote or send, or what is still missing (one thing at a time, top to bottom). */
export function toTerms(f: OfferForm, refs: Record<string, number>, pricing: Pricing, asked?: number): { terms: Terms } | { missing: string } {
  const pct = ratePct(f, refs)
  if (pct === null) return { missing: f.mode === 'rate' ? 'Enter a rate to see what the client would pay.' : 'Choose a reference rate and your margin.' }
  if (pct < 0 || pct > 100) return { missing: 'The rate must be between 0 and 100%.' }
  const amount = num(f.amount); if (!amount || amount <= 0) return { missing: 'Enter the amount you offer.' }
  const term = num(f.term); if (!term || !Number.isInteger(term) || term <= 0) return { missing: 'Enter the term in whole months.' }
  const validity = num(f.validity)
  if (f.validity.trim() && (!validity || !Number.isInteger(validity) || validity < 1)) return { missing: 'Enter how many days the offer stays valid.' }
  const fees: Fee[] = []
  for (const r of f.fees) {
    const v = num(r.value)
    if (!r.label.trim() || !v || v <= 0) return { missing: 'Give every fee a name and a value, or remove it.' }
    fees.push({ label: r.label.trim(), type: r.type, value: v, when: r.type === 'percent' ? 'upfront' : r.when })
  }
  const split = Object.entries(f.split)
  const allocations = split.map(([product_type, l]) => ({ product_type, amount_offered: num(l.amount) ?? 0, rate: toFraction(num(l.rate) ?? pct), term_months: term }))
  if (allocations.some((a) => a.amount_offered <= 0)) return { missing: 'Enter an amount for every product in the split.' }
  return {
    terms: {
      rate: toFraction(pct), rate_type: f.rateType, amount_offered: amount, term_months: term,
      ...(validity ? { rate_valid_days: validity } : {}),
      fee_structure: {
        fees,
        ...(f.mode === 'reference' ? { reference: { code: f.reference, margin_pct: num(f.margin) ?? 0 } } : {}),
        ...(f.late.trim() && pricing !== 'pays_customer' ? { late_charges: f.late.trim() } : {}),
      },
      ...(f.conditions.trim() ? { conditions: f.conditions.trim() } : {}),
      ...(asked !== undefined && amount < asked && f.counterReason.trim() ? { counter_reason: f.counterReason.trim() } : {}),
      ...(allocations.length ? { allocations } : {}),
    },
  }
}
