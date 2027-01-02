/**
 * A rule in plain words, one fact per line, and what differs between two versions of it.
 * For the person who approves it: every part of the rule must come out here, also one this
 * portal's own rule builder can't make (a rule sent through the API may nest conditions).
 */
import { locale } from '@/shared/lib/market'
import { FIELD_LABELS, INTEREST_LABELS, OP_LABELS, feeSummary, mur, productLabel, signed } from './labels'
import type { Leaf, Predicate, RateGrid, RuleVersion } from '../types'

type Told = Pick<RuleVersion, 'predicate' | 'action' | 'guardrails'>
interface Fact { key: string; label: string; value: string }
export interface Row { field: string; before: string | null; after: string | null }

const MONEY = new Set(['amount', 'gross_monthly_income', 'existing_monthly_repayment', 'target_amount', 'monthly_contribution', 'net_worth'])

type Names = Record<string, string>
function word(field: string, v: unknown, departments: Names): string {
  if (field === 'department') return departments[String(v)] ?? 'a department that no longer exists'
  if (field === 'interest_payment') return INTEREST_LABELS[String(v)] ?? String(v)
  if (typeof v === 'boolean') return v ? 'Yes' : 'No'
  if (typeof v === 'number') return MONEY.has(field) ? mur(v) : v.toLocaleString(locale())
  return field === 'product' ? productLabel(String(v)) : String(v).replace(/_/g, ' ')
}

function sayValue({ field, op, value }: Leaf, names: Names): string {
  const list = Array.isArray(value) ? value.map((v) => word(field, v, names)) : [word(field, value, names)]
  if (field === 'risk_tier' && op === 'lte') return `${list[0]} or better`
  if (field === 'risk_tier' && op === 'gte') return `${list[0]} or weaker`
  if (op === 'between') return `${list[0]} to ${list[1]}`
  if (op === 'eq' || op === 'in') return list.join(' or ')
  return `${OP_LABELS[op].replace('is a', 'A')} ${list[0]}`
}

const nameOf = (f: string) => FIELD_LABELS[f] ?? f

/** A condition inside another one, as a sentence. */
function say(p: Predicate, names: Names): string {
  if ('field' in p) return `${nameOf(p.field)}: ${sayValue(p, names)}`
  if ('not' in p) return `NOT (${say(p.not, names)})`
  return 'all' in p ? `(${p.all.map((x) => say(x, names)).join(') AND (')})` : `(${p.any.map((x) => say(x, names)).join(') OR (')})`
}

const pct = (v: number) => `${v}%`

export function facts({ predicate, action: a, guardrails: g }: Told, departments: Names = {}): Fact[] {
  const out: Fact[] = []
  const add = (key: string, label: string, value: string | null | undefined) => { if (value) out.push({ key, label, value }) }

  const seen: Record<string, number> = {}
  const top = 'all' in predicate ? predicate.all : [predicate]
  if (!top.some((p) => 'field' in p && p.field === 'product')) add('product', 'Product', 'Any product')
  for (const p of top) {
    const field = 'field' in p ? p.field : 'also'
    const n = (seen[field] = (seen[field] ?? 0) + 1)
    const key = n === 1 ? field : `${field}:${n}`
    if ('field' in p) add(key, nameOf(p.field), sayValue(p, departments)); else add(key, 'And also', say(p, departments))
  }

  const ref = a.reference?.code
  const rate = (v: number) => (ref ? `${ref} ${signed(v)}` : pct(v))
  add('rate', 'Rate a year', a.grid ? `From the rate grid${ref ? `, as a margin over ${ref}` : ''}` : a.rate_pct == null ? null : rate(a.rate_pct))
  if (!a.grid) for (const [t, v] of Object.entries(a.rate_by_tier ?? {})) add(`rate:${t}`, `Rate for tier ${t}`, rate(v))
  if (a.interest_adjust) for (const [k, name] of Object.entries(INTEREST_LABELS)) {
    const move = a.interest_adjust[k]
    add(`interest:${k}`, `Interest paid ${name.toLowerCase()}`, move === undefined ? 'No bid' : move === 0 ? 'The rate as it is' : `${signed(move)} points on the rate`)
  }
  add('type', 'Rate type', a.rate_type === 'fixed' ? 'Fixed' : 'Variable')
  const amount = a.amount.value ?? 0
  add('offer', 'Amount offered', { requested: 'What was asked', qualified: 'The most the client qualifies for, never more than asked',
    pct_of_requested: `${amount}% of what was asked`, fixed: `${mur(amount)}, never more than asked` }[a.amount.mode])
  add('term', 'Term offered', a.term.mode === 'requested' ? 'What was asked' : `${a.term.value} months`)
  add('fees', 'Fees', feeSummary(a))
  add('late', 'Late payment', a.late_charges)
  add('conditions', 'Conditions the client reads', a.conditions)
  add('days', 'Offer valid for', `${a.rate_valid_days} days`)
  add('bids', 'Most bids a day', String(g.max_bids_per_day))
  add('sum', 'Most money a day', mur(g.max_amount_per_day))
  add('until', 'Stops on', g.expires_at?.slice(0, 10))
  return out
}

/** Everything in the rule, or with `was` only what differs from it. */
export function ruleRows(now: Told, was?: Told | null, departments: Names = {}): Row[] {
  const after = facts(now, departments)
  if (!was) return after.map((f) => ({ field: f.label, before: null, after: f.value }))
  const before = new Map(facts(was, departments).map((f) => [f.key, f]))
  const rows: Row[] = []
  for (const f of after) {
    const b = before.get(f.key)
    if (b?.value !== f.value) rows.push({ field: f.label, before: b?.value ?? 'Not set', after: f.value })
    before.delete(f.key)
  }
  for (const b of before.values()) rows.push({ field: b.label, before: b.value, after: 'Removed' })
  return rows
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** undefined: the two share no cells to compare (one has no grid, or its bands differ). */
export function comparable(now: RateGrid | undefined, was: RateGrid | undefined): RateGrid | undefined {
  return now && was && same(now.amount_bands, was.amount_bands) && same(now.term_bands, was.term_bands) ? was : undefined
}

export const sameGrid = (now: RateGrid | undefined, was: RateGrid | undefined): boolean => {
  if (!now || !was) return now === was
  return !!comparable(now, was) && same(Object.entries(now.rates).sort(), Object.entries(was.rates).sort())
}

/** How many cells are priced otherwise than before. */
export function changedCells(now: RateGrid, was: RateGrid | undefined): number {
  const old = comparable(now, was)
  if (!old) return 0
  return Object.entries(now.rates).reduce((n, [tier, rows]) =>
    n + rows.flat().filter((v, i) => old.rates[tier] && old.rates[tier].flat()[i] !== v).length, 0)
}
