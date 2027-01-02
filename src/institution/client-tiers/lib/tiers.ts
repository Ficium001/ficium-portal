/** A bank's own client tiers (ficium-portal-api /institution/client-tiers): shapes, words, and the form's draft. */
import { currency, locale } from '@/shared/lib/market'

type Op = 'gte' | 'lte' | 'between' | 'eq' | 'in'
export interface Condition { field: string; op: Op; value: unknown }
export interface Policy {
  tiers: { code: string; name: string }[]
  /** One set of rules per group of products. A tier without an entry isn't used there; [] is "everyone else". */
  criteria: { products: string[]; rules: Record<string, Condition[]> }[]
}
export interface Field { field: string; kind: 'num' | 'str' | 'bool'; unit?: 'money' | 'pct' | 'years' | 'months'; label: string; options?: string[]
  /** The only amounts it can be compared with (net worth: the bank's own limits). */
  choices?: number[]
  /** What its options are called, when they are keys of the bank's own. */
  names?: Record<string, string> }

export type Seen = Condition & { actual?: unknown }
/** A client's tier for this bank, and why. code null: in none of the bank's tiers, or no tier for this product. */
export interface ClientTier {
  source: 'bank' | 'ficium'; code: string | null; name: string | null; covered?: boolean
  met?: Seen[]; missed?: { code: string; name: string; failed: Seen[] }[]
}

interface Reader { kind: 'automatic_offer' | 'approval' | 'routing'; name: string; live: boolean; tiers: string[] }
export interface TiersState {
  live: { version_no: number; policy: Policy; live_from: string; approved_by: string | null } | null
  pending: { action_id: string; policy: Policy | null; effect: string | null; reason: string | null; maker_name: string | null; created_at: string } | null
  can_change: boolean
  ever_set: boolean
  fields: Field[]
  products: string[]
  starter: Policy
  used_by: Reader[]
}
export interface TiersPreview {
  days: number; requests_checked: number; unclassified: number; used_by: Reader[]
  tiers: { code: string; name: string; count: number }[]
  sample: { request_id: string; product_label: string; amount: number; currency: string; was: ClientTier; now: ClientTier }[]
}
export interface TiersVersion {
  version_no: number; policy: Policy | null; is_live: boolean; live_from: string; live_until: string | null
  reason: string | null; asked_by: string | null; approved_by: string | null
}

// ── words ───────────────────────────────────────────────────────────────────

const PRODUCTS: Record<string, string> = {
  mortgage: 'Home loan', personal_loan: 'Personal loan', leasing: 'Vehicle loan', sme_loan: 'SME loan',
  business_loan: 'Business loan', credit_card: 'Credit card', overdraft: 'Overdraft', fixed_deposit: 'Fixed deposit', savings_account: 'Savings account',
  business_account: 'Business account', investment_account: 'Investment account', equities: 'Shares', unit_trust: 'Unit trust', savings_plan: 'Savings plan',
  government_bonds: 'Government bonds', offshore_investment: 'Offshore investment', mixed_portfolio: 'Mixed portfolio',
}
export const productName = (p: string) => PRODUCTS[p] ?? p.replace(/_/g, ' ')

const OPTIONS: Record<string, string> = {
  employed: 'Employed', self_employed: 'Self-employed', business_owner: 'Business owner', freelance: 'Freelance', retired: 'Retired',
  student: 'Student', unemployed: 'Not working', permanent: 'Permanent', contract: 'Contract', temporary: 'Temporary',
  checked: 'Checked by Ficium', payslip_provided: 'Payslip provided', told: 'Told by the client only', negative: 'Negative',
  residential_property: 'Home', land: 'Land', vehicle: 'Vehicle', business_asset: 'Business asset', none: 'None',
}
export const optionName = (o: string) => OPTIONS[o] ?? PRODUCTS[o] ?? o

// Labels for the places that show a reason without having loaded the list of fields.
const LABELS: Record<string, [string, Field['unit']?]> = {
  gross_monthly_income: ['Monthly income', 'money'], dsr_post_pct: ['Share of income for repayments, with this loan', 'pct'],
  dsr_current_pct: ['Share of income for repayments, today', 'pct'], years_employed: ['Years in this work', 'years'],
  ltv_pct: ['Loan as a share of the property or vehicle', 'pct'], existing_monthly_repayment: ['Repays each month today', 'money'],
  employment_status: ['Work'], employment_type: ['Type of contract'], income_basis: ['Proof of income'], income_currency: ['Paid in'],
  product: ['Product'], amount: ['Amount asked for', 'money'], term_months: ['Length', 'months'], currency: ['Currency asked for'], tier: ['Client tier'],
  net_worth: ['Net worth', 'money'], secured: ['Has security'], department: ['Department'], collateral_type: ['Security'], kyc_verified: ['Identity confirmed'], has_existing_loans: ['Has other loans'], joint: ['Two people ask together'],
}
const labelOf = (f: string) => LABELS[f]?.[0] ?? f.replace(/_/g, ' ')

function show(field: string, v: unknown): string {
  if (v == null) return 'not known'
  if (typeof v === 'boolean') return v ? 'yes' : 'no'
  if (typeof v !== 'number') return optionName(String(v))
  const n = v.toLocaleString(locale())
  const unit = LABELS[field]?.[1]
  return unit === 'money' ? `${currency()} ${n}` : unit === 'pct' ? `${n}%` : unit === 'years' || unit === 'months' ? `${n} ${v === 1 ? unit.slice(0, -1) : unit}` : n
}

/** "Monthly income: at least MUR 85,000" */
export function conditionWords(c: Condition): string {
  const label = labelOf(c.field)
  if (c.op === 'gte') return `${label}: at least ${show(c.field, c.value)}`
  if (c.op === 'lte') return `${label}: at most ${show(c.field, c.value)}`
  if (c.op === 'between') { const [a, b] = c.value as unknown[]; return `${label}: ${show(c.field, a)} to ${show(c.field, b)}` }
  if (c.op === 'in') return `${label}: ${(c.value as unknown[]).map((x) => show(c.field, x)).join(' or ')}`
  return `${label}: ${show(c.field, c.value)}`
}

/** "Monthly income is MUR 60,000, needs at least MUR 85,000" */
export function failedWords(c: Seen): string {
  const needs = conditionWords(c).slice(labelOf(c.field).length + 2)
  return c.actual == null ? `${labelOf(c.field)} is not known, needs ${needs}` : `${labelOf(c.field)} is ${show(c.field, c.actual)}, needs ${needs}`
}

/** "Private (A)"; Ficium's own is a letter. */
export const tierName = (t: ClientTier | null | undefined): string | null =>
  !t ? null : t.code == null ? (t.source === 'bank' && t.covered !== false ? 'In none of your tiers' : null) : t.name ? `${t.name} (${t.code})` : t.code

/** The tier to show for a request. An older API sends Ficium's letter only. */
export const shownTier = (r: { client_tier?: ClientTier | null; ficium_risk_tier?: string | null }): string | null =>
  r.client_tier ? tierName(r.client_tier) : r.ficium_risk_tier ?? null

/** Why this tier and not a better one, a line each. Nothing for Ficium's tier: a bank can't see how it is worked out. */
export function tierReasons(t: ClientTier | null | undefined): string[] {
  if (!t || t.source !== 'bank' || t.covered === false) return []
  const met = t.code ? [t.met?.length ? `${t.name}: ${t.met.map((c) => `${labelOf(c.field).toLowerCase()} ${show(c.field, c.actual)}`).join(', ')}.`
    : `${t.name} takes everyone who fits no better tier.`] : ['No tier fits, so nothing is offered automatically: a person decides.']
  return [...met, ...(t.missed ?? []).map((m) => `Not ${m.name}: ${m.failed.map(failedWords).join('; ')}.`)]
}

// ── the form ────────────────────────────────────────────────────────────────

export interface DraftCond { field: string; op: Op; a: string; b: string; many: string[] }
/** null: the tier isn't used for these products. */
export interface DraftGroup { products: string[]; rules: (DraftCond[] | null)[] }
/** Tiers by position: 0 is the best and gets letter A. */
export interface Draft { names: string[]; groups: DraftGroup[] }

export const MAX_TIERS = 6
export const letter = (i: number) => String.fromCharCode(65 + i)

const LOWER_IS_BETTER = new Set(['dsr_post_pct', 'dsr_current_pct', 'ltv_pct', 'existing_monthly_repayment'])
export const newCond = (f: Field): DraftCond => ({
  field: f.field, op: f.kind === 'num' ? (LOWER_IS_BETTER.has(f.field) ? 'lte' : 'gte') : f.kind === 'bool' ? 'eq' : 'in',
  a: f.kind === 'bool' ? 'true' : f.choices?.length ? String(f.choices[f.choices.length - 1]) : '', b: '', many: [],
})

export function condDraft(c: Condition): DraftCond {
  const v = c.value as unknown[]
  return { field: c.field, op: c.op, a: c.op === 'between' ? String(v[0]) : c.op === 'in' ? '' : String(c.value),
           b: c.op === 'between' ? String(v[1]) : '', many: c.op === 'in' ? v.map(String) : [] }
}

/** The condition to send, or a sentence saying what to fix. `where` names the tier or the rule. */
export function condFrom(c: DraftCond, fields: Field[], where: string): Condition | string {
  const f = fields.find((x) => x.field === c.field)
  const at = `${where}, ${f?.label.toLowerCase() ?? c.field}`
  const num = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(/[,\s%]/g, '')))
  if (f?.kind === 'bool') return { field: c.field, op: c.op, value: c.a === 'true' }
  if (f?.kind === 'str') return c.many.length ? { field: c.field, op: c.op, value: c.many } : `${at}: choose at least one.`
  if (c.op === 'between') {
    const value = [num(c.a), num(c.b)]
    return value.some(Number.isNaN) ? `${at}: enter two numbers.` : { field: c.field, op: c.op, value }
  }
  const value = num(c.a)
  return Number.isNaN(value) ? `${at}: enter a number.` : { field: c.field, op: c.op, value }
}

export function toDraft(p: Policy): Draft {
  return {
    names: p.tiers.map((t) => t.name),
    groups: p.criteria.map((g) => ({
      products: [...g.products],
      rules: p.tiers.map((t) => g.rules[t.code]?.map(condDraft) ?? null),
    })),
  }
}

/** The policy to send, or a sentence saying what to fix. The server checks the rest and says so in words. */
export function toPolicy(d: Draft, fields: Field[]): Policy | string {
  const tiers = d.names.map((n, i) => ({ code: letter(i), name: n.trim() }))
  const nameless = tiers.find((t) => !t.name)
  if (nameless) return `Give tier ${nameless.code} a name.`
  const criteria: Policy['criteria'] = []
  for (const g of d.groups) {
    if (!g.products.length) return 'Choose the products each set of rules is for, or remove the set.'
    const rules: Record<string, Condition[]> = {}
    for (const [i, conds] of g.rules.entries()) {
      if (!conds) continue
      rules[letter(i)] = []
      for (const c of conds) {
        const ready = condFrom(c, fields, tiers[i]!.name)
        if (typeof ready === 'string') return ready
        rules[letter(i)]!.push(ready)
      }
    }
    criteria.push({ products: g.products, rules })
  }
  return { tiers, criteria }
}

export const addTier = (d: Draft): Draft => ({ names: [...d.names, ''], groups: d.groups.map((g) => ({ ...g, rules: [...g.rules, null] })) })
/** The tiers after it move up a letter. */
export const removeTier = (d: Draft, i: number): Draft => ({
  names: d.names.filter((_, j) => j !== i), groups: d.groups.map((g) => ({ ...g, rules: g.rules.filter((_, j) => j !== i) })),
})
