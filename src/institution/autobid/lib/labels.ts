/** Plain-language labels for autobid's vocabulary, modes and outcomes. */
import { currency, locale } from '@/shared/lib/market'
import type { ApprovalMode, DecisionMode, Op, Outcome, PricingTrace, RuleAction, RuleSummary } from '../types'

export const FIELD_LABELS: Record<string, string> = {
  product: 'Product',
  amount: 'Amount requested',
  term_months: 'Term (months)',
  currency: 'Currency',
  risk_tier: 'Client tier',
  section: 'Section of your bank',
  ficium_score: 'Ficium score',
  kyc_verified: 'Identity verified',
  income_verified: 'Income checked by Ficium',
  income_basis: 'Who vouches for the income',
  employment_status: 'Employment status',
  employment_type: 'Employment type',
  years_employed: 'Years employed',
  gross_monthly_income: 'Gross monthly income',
  income_currency: 'Currency of the pay',
  dsr_current_pct: 'Debt service ratio now (%)',
  dsr_post_pct: 'Debt service ratio after, at this rule’s price (%)',
  has_existing_loans: 'Has existing loans',
  existing_monthly_repayment: 'Existing monthly repayment',
  net_worth: 'Net worth',
  affordability_score: 'Affordability score',
  age: 'Age',
  joint: 'Two people ask together',
  collateral_type: 'Collateral type',
  ltv_pct: 'Loan to value (%)',
  risk_appetite: 'Risk appetite',
  investment_horizon: 'Investment horizon',
  liquidity_pref: 'Liquidity preference',
  interest_payment: 'Interest paid',
  target_amount: 'Target amount',
  monthly_contribution: 'Monthly contribution',
}

export const INTEREST_LABELS: Record<string, string> = {
  quarterly: 'Quarterly', half_yearly: 'Half-yearly', yearly: 'Yearly', at_maturity: 'At maturity',
}
export const signed = (v: number) => `${v < 0 ? '−' : '+'}${Math.abs(v)}`

export const OP_LABELS: Record<Op, string> = {
  eq: 'is', in: 'is one of', between: 'is between', lte: 'is at most', gte: 'is at least',
}
export const TIER_OP_LABELS: Partial<Record<Op, string>> = {
  lte: 'is this tier or better', gte: 'is this tier or weaker',
}

/** One-line summary of how a rule prices: "9.9% fixed", "Grid 4×3×3 · PLR + margin". */
export function pricingSummary(a: RuleAction | null | undefined): string {
  if (!a) return '—'
  return a.amount?.mode === 'qualified' ? `${rateSummary(a)} · up to what the client qualifies for` : rateSummary(a)
}

/** "Processing fee 1%, Account fee MUR 100 a month" */
export function feeSummary(a: RuleAction | null | undefined): string {
  if (!a?.fees?.length) return 'No fees'
  return a.fees.map((f) => `${f.label} ${f.type === 'percent' ? `${f.value}%` : mur(f.value)}${f.when === 'monthly' ? ' a month' : ''}`).join(', ')
}

function rateSummary(a: RuleAction): string {
  const ref = a.reference ? ` · ${a.reference.code} + margin` : ''
  const paid = a.interest_adjust ? ' (by when interest is paid)' : ''
  if (a.grid) {
    const rows = Object.keys(a.grid.rates).length
    return `Rate grid ${rows}×${a.grid.amount_bands.length}×${a.grid.term_bands.length}${paid}${ref} · ${a.rate_type}`
  }
  const tiers = (a.rate_by_tier && Object.keys(a.rate_by_tier).length ? ' (by tier)' : '') + paid
  return a.reference
    ? `${a.reference.code} ${(a.rate_pct ?? 0) >= 0 ? '+' : ''}${a.rate_pct}${tiers} · ${a.rate_type}`
    : `${a.rate_pct}%${tiers} ${a.rate_type}`
}

/** "PLR 6.5% + 1.75 = 8.25% · tier B, 500,000-2,000,000 MUR, 0-60 months" */
export function pricingWhy(t: PricingTrace | null | undefined): string | null {
  if (!t) return null
  const cell = t.source === 'grid'
    ? [t.tier === 'ANY' ? null : `tier ${t.tier}`, t.amount_band, t.term_band].filter(Boolean).join(', ')
    : t.source === 'tier' ? `tier ${t.tier} rate` : null
  const ref = t.reference_code != null
    ? `${t.reference_code} ${t.reference_rate_pct}% ${(t.margin_pct ?? 0) >= 0 ? '+' : '−'} ${Math.abs(t.margin_pct ?? 0)} = ${t.rate_pct}%`
    : null
  const paid = t.interest_payment ? `interest ${(INTEREST_LABELS[t.interest_payment] ?? t.interest_payment).toLowerCase()}${t.interest_adjust_pct ? ` ${signed(t.interest_adjust_pct)}` : ''}` : null
  return [ref, cell, paid].filter(Boolean).join(' · ') || null
}

export const productLabel = (p: string) =>
  p.split('_').map((w, i) => (i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w)).join(' ')

export const DECISION_MODES: { key: DecisionMode; label: string; hint: string }[] = [
  { key: 'rules', label: 'Ficium rules',
    hint: 'Your approved rules decide and price each bid. Nothing leaves Ficium.' },
  { key: 'external', label: 'Your decision engine',
    hint: 'Ficium sends each request to your own system over a signed HTTPS call; it answers bid or decline.' },
  { key: 'rules_then_external', label: 'Rules, then your engine',
    hint: 'Your rules pick which requests to consider; your engine then decides and prices them.' },
]

export const APPROVAL_MODES: { key: ApprovalMode; label: string; hint: string }[] = [
  { key: 'queue_for_approval', label: 'A person approves every auto-bid',
    hint: 'Auto-bids wait in your bid approvals; a checker sends or rejects each one.' },
  { key: 'pre_approved', label: 'Send at once',
    hint: 'The approved rule (or your engine) is the second pair of eyes; bids go to the borrower immediately, within your daily limits.' },
]

export const OUTCOMES: Record<Outcome, { label: string; tone: string }> = {
  bid_placed:           { label: 'Bid sent',               tone: 'success' },
  queued_for_approval:  { label: 'Waiting for approval',   tone: 'pending' },
  declined_by_engine:   { label: 'Your engine declined',   tone: 'inactive' },
  declined_by_rule:     { label: 'Your rule: no bid',      tone: 'inactive' },
  no_match:             { label: 'No rule matched',        tone: 'inactive' },
  suppressed_guardrail: { label: 'Rule limit reached',     tone: 'expired' },
  suppressed_exposure:  { label: 'Daily limit reached',    tone: 'expired' },
  skipped_compliance:   { label: 'Compliance documents',   tone: 'expired' },
  skipped_product:      { label: 'Product not enabled',    tone: 'inactive' },
  engine_unavailable:   { label: 'Engine did not answer',  tone: 'failed' },
  error:                { label: 'Error',                  tone: 'failed' },
}

export const STATUS_LABELS: Record<string, string> = {
  draft: 'Draft', pending_approval: 'Waiting for approval', active: 'Active', paused: 'Paused',
  rejected: 'Rejected', retired: 'Retired',
}

/** A rule bids with its approved version while the next one is written: say both. */
export function ruleState(r: Pick<RuleSummary, 'status' | 'bidding' | 'paused' | 'live_version_no' | 'current_version_no'>): { status: string; next?: string } {
  if (!r.live_version_no || r.live_version_no === r.current_version_no || r.status === 'retired') return { status: r.status }
  const next = { draft: 'is a draft', pending_approval: 'waits for approval', rejected: 'was rejected' }[r.status as string]
  return { status: r.paused ? 'paused' : 'active', next: next && `Version ${r.current_version_no} ${next}` }
}

export const RULE_TONE: Record<string, string> = {
  draft: 'draft', pending_approval: 'pending', active: 'active', paused: 'expired',
  rejected: 'rejected', retired: 'withdrawn',
}

export const mur = (n: number) => `${currency()} ${Math.round(n).toLocaleString(locale())}`
