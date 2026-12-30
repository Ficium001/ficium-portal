/** The rule builder: the most the client qualifies for, and the fees and late charges of an offer. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@/shared/lib/portalApi', () => ({ portalApi: api, PortalApiError: class extends Error {} }))

import { RuleBuilder } from './RuleBuilder'
import type { RuleDetail, Vocabulary } from '../types'

let root: Root; let el: HTMLDivElement
beforeEach(() => { el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el); api.get.mockResolvedValue([]); api.post.mockResolvedValue({}) })
afterEach(() => { act(() => root.unmount()); el.remove(); vi.resetAllMocks() })

const field = (label: string) => document.querySelector(`[aria-label="${label}"]`) as HTMLInputElement | HTMLSelectElement | null
const type = (el: HTMLInputElement, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
})
const press = (label: string) => act(async () => { [...document.querySelectorAll('button')].find((b) => b.textContent?.includes(label))!.click() })
const open = async (action: Record<string, unknown> = {}) => {
  const vocabulary = { fields: [], products: ['personal_loan'], risk_tiers: ['A'], grid: { max_bands: 8, max_term_months: 480 }, margin_pct: { min: -50, max: 50 } } as unknown as Vocabulary
  const existing = { rule: { id: 'r1', name: 'Loans', priority: 100 }, mine: true, can_approve: false, current_version: {
    predicate: { field: 'product', op: 'eq', value: 'personal_loan' }, guardrails: { max_bids_per_day: 5, max_amount_per_day: 1000000 },
    action: { rate_pct: 9, rate_type: 'fixed', amount: { mode: 'pct_of_requested', value: 80 }, term: { mode: 'requested' }, rate_valid_days: 14, ...action } } } as unknown as RuleDetail
  await act(async () => { root.render(<QueryClientProvider client={new QueryClient()}><RuleBuilder vocabulary={vocabulary} existing={existing} onClose={() => {}} /></QueryClientProvider>) })
}
const saved = () => api.post.mock.calls[0]![1].action

it('offers the most the client qualifies for', async () => {
  await open()
  expect(field('Amount value')).toBeTruthy()
  await act(async () => { const s = field('Amount mode')!; s.value = 'qualified'; s.dispatchEvent(new Event('change', { bubbles: true })) })
  expect(field('Amount value')).toBeNull()
  expect(document.body.textContent).toContain('If the income isn’t known, there is no bid')
  await press('Save as draft')
  expect(saved().amount).toEqual({ mode: 'qualified' })
})

it('keeps the fees and late charges of a rule, and says when a fee is unfinished', async () => {
  await open({ fees: [{ label: 'Account fee', type: 'fixed', value: 100, when: 'monthly' }], late_charges: '2% a year' })
  expect(field('Account fee value')!.value).toBe('100')
  await press('Processing fee')
  await press('Save as draft')
  expect(api.post).not.toHaveBeenCalled()
  expect(document.body.textContent).toContain('Give every fee a name and a value, or remove it.')
  await type(field('Processing fee value') as HTMLInputElement, '1.5')
  await press('Save as draft')
  expect(saved().fees).toEqual([
    { label: 'Account fee', type: 'fixed', value: 100, when: 'monthly' },
    { label: 'Processing fee', type: 'percent', value: 1.5, when: 'upfront' },
  ])
  expect(saved().late_charges).toBe('2% a year')
})

describe('a rate for each way interest is paid', () => {
  const paid = (how: string) => field(`Interest paid ${how}`) as HTMLInputElement
  const deposits = async (products: string[], action: Record<string, unknown> = {}) => {
    const vocabulary = { fields: [], products: ['fixed_deposit', 'personal_loan'], risk_tiers: ['A'], interest_products: ['fixed_deposit'],
      interest_payments: ['quarterly', 'half_yearly', 'yearly', 'at_maturity'] } as unknown as Vocabulary
    const existing = { rule: { id: 'r1', name: 'Deposits', priority: 100 }, current_version: { predicate: { field: 'product', op: 'in', value: products },
      guardrails: { max_bids_per_day: 5, max_amount_per_day: 1000000 },
      action: { rate_pct: 4, rate_type: 'fixed', amount: { mode: 'requested' }, term: { mode: 'requested' }, rate_valid_days: 14, ...action } } } as unknown as RuleDetail
    await act(async () => { root.render(<QueryClientProvider client={new QueryClient()}><RuleBuilder vocabulary={vocabulary} existing={existing} onClose={() => {}} /></QueryClientProvider>) })
  }
  const box = () => [...document.querySelectorAll('label')].find((l) => l.textContent?.includes('each way interest is paid'))?.querySelector('input')

  it('starts every way at the same rate, and an empty one makes no bid', async () => {
    await deposits(['fixed_deposit'])
    await act(async () => { box()!.click() })
    await type(paid('quarterly'), '-0.4')
    await type(paid('half-yearly'), '')
    await press('Save as draft')
    expect(saved().interest_adjust).toEqual({ quarterly: -0.4, yearly: 0, at_maturity: 0 })
  })
  it('keeps what a rule has, and drops it when switched off', async () => {
    await deposits(['fixed_deposit'], { interest_adjust: { quarterly: -0.4 } })
    expect(paid('quarterly').value).toBe('-0.4')
    expect(paid('yearly').value).toBe('')
    await act(async () => { box()!.click() })
    await press('Save as draft')
    expect(saved()).not.toHaveProperty('interest_adjust')
  })
  it('is not offered on a rule for loans too', async () => {
    await deposits(['fixed_deposit', 'personal_loan'])
    expect(box()).toBeUndefined()
  })
})
