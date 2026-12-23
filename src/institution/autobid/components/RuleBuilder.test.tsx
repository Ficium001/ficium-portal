/** The rule builder saves "the most the client qualifies for" as its own amount, with no number to fill in. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@/shared/lib/portalApi', () => ({ portalApi: api, PortalApiError: class extends Error {} }))

import { RuleBuilder } from './RuleBuilder'
import type { RuleDetail, Vocabulary } from '../types'

let root: Root; let el: HTMLDivElement
beforeEach(() => { el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el); api.get.mockResolvedValue([]); api.post.mockResolvedValue({}) })
afterEach(() => { act(() => root.unmount()); el.remove(); vi.resetAllMocks() })

const field = (label: string) => document.querySelector(`[aria-label="${label}"]`) as HTMLInputElement | HTMLSelectElement | null
it('offers the most the client qualifies for', async () => {
  const vocabulary = { fields: [], products: ['personal_loan'], risk_tiers: ['A'], grid: { max_bands: 8, max_term_months: 480 }, margin_pct: { min: -50, max: 50 } } as unknown as Vocabulary
  const existing = { rule: { id: 'r1', name: 'Loans', priority: 100 }, mine: true, can_approve: false, current_version: {
    predicate: { field: 'product', op: 'eq', value: 'personal_loan' }, guardrails: { max_bids_per_day: 5, max_amount_per_day: 1000000 },
    action: { rate_pct: 9, rate_type: 'fixed', amount: { mode: 'pct_of_requested', value: 80 }, term: { mode: 'requested' }, rate_valid_days: 14 } } } as unknown as RuleDetail
  await act(async () => { root.render(<QueryClientProvider client={new QueryClient()}><RuleBuilder vocabulary={vocabulary} existing={existing} onClose={() => {}} /></QueryClientProvider>) })
  expect(field('Amount value')).toBeTruthy()
  await act(async () => { const s = field('Amount mode')!; s.value = 'qualified'; s.dispatchEvent(new Event('change', { bubbles: true })) })
  expect(field('Amount value')).toBeNull()
  expect(document.body.textContent).toContain('If the income isn’t known, there is no bid')
  await act(async () => { [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Save as draft'))!.click() })
  expect(api.post.mock.calls[0]![1].action.amount).toEqual({ mode: 'qualified' })
})
