import { describe, expect, it } from 'vitest'
import { facts, ruleRows, sameGrid } from './describe'
import type { Predicate, RuleAction } from '../types'

const action: RuleAction = { rate_pct: 9.5, rate_type: 'fixed', amount: { mode: 'requested' }, term: { mode: 'requested' }, rate_valid_days: 14, fees: [] }
const rule = (predicate: Predicate, over: Partial<RuleAction> = {}) =>
  ({ predicate, action: { ...action, ...over }, guardrails: { max_bids_per_day: 20, max_amount_per_day: 1_000_000 } })
const loans: Predicate = { all: [{ field: 'product', op: 'in', value: ['personal_loan', 'mortgage'] }, { field: 'risk_tier', op: 'lte', value: 'B' }, { field: 'age', op: 'gte', value: 21 }] }
const told = (r: ReturnType<typeof rule>) => Object.fromEntries(facts(r).map((f) => [f.label, f.value]))

describe('a rule in plain words', () => {
  it('says who it bids on and what it offers', () => {
    expect(told(rule(loans))).toMatchObject({
      Product: 'Personal loan or Mortgage', 'Client tier': 'B or better', Age: 'At least 21',
      'Rate a year': '9.5%', Fees: 'No fees', 'Amount offered': 'What was asked', 'Most bids a day': '20' })
  })

  it('hides no condition, also one the rule builder cannot make', () => {
    const t = told(rule({ all: [{ field: 'amount', op: 'between', value: [1000, 5000] },
      { any: [{ field: 'kyc_verified', op: 'eq', value: true }, { not: { field: 'risk_tier', op: 'eq', value: 'D' } }] }] }))
    expect(t.Product).toBe('Any product')
    expect(t['Amount requested']).toMatch(/1,000 to .*5,000/)
    expect(t['And also']).toBe('(Identity verified: Yes) OR (NOT (Client tier: D))')
    expect(told(rule({ not: { field: 'product', op: 'eq', value: 'mortgage' } }))['And also']).toBe('NOT (Product: Mortgage)')
  })

  it('writes a margin as one, below zero too', () => {
    expect(told(rule(loans, { reference: { code: 'PLR' }, rate_pct: 1.5, rate_by_tier: { A: -0.25 } })))
      .toMatchObject({ 'Rate a year': 'PLR +1.5', 'Rate for tier A': 'PLR −0.25' })
  })

  it('says what each way to pay interest does to the rate', () => {
    expect(told(rule({ field: 'interest_payment', op: 'in', value: ['half_yearly', 'yearly'] }, { interest_adjust: { quarterly: -0.4, at_maturity: 0 } }))).toMatchObject({
      'Interest paid': 'Half-yearly or Yearly', 'Interest paid quarterly': '−0.4 points on the rate', 'Interest paid yearly': 'No bid', 'Interest paid at maturity': 'The rate as it is' })
  })

  it('shows only what differs, and what is no longer checked', () => {
    const now = rule({ all: [{ field: 'product', op: 'in', value: ['personal_loan', 'mortgage'] }, { field: 'risk_tier', op: 'lte', value: 'C' }] }, { late_charges: '2% a year' })
    expect(ruleRows(now, rule(loans))).toEqual([
      { field: 'Client tier', before: 'B or better', after: 'C or better' },
      { field: 'Late payment', before: 'Not set', after: '2% a year' },
      { field: 'Age', before: 'At least 21', after: 'Removed' },
    ])
    expect(ruleRows(now, now)).toEqual([])
  })

  it('compares grids by what they hold, not the order of the tiers', () => {
    const g = (rates: Record<string, (number | null)[][]>) => ({ amount_bands: [0], term_bands: [0], rates })
    expect(sameGrid(g({ A: [[9]], B: [[10]] }), g({ B: [[10]], A: [[9]] }))).toBe(true)
    expect(sameGrid(g({ A: [[9]] }), g({ A: [[null]] }))).toBe(false)
    expect(sameGrid(g({ A: [[9]] }), undefined)).toBe(false)
  })
})
