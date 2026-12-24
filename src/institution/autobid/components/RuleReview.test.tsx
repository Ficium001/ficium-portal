/** The approver reads what differs, and decides on exactly the version they read. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@/shared/lib/portalApi', () => ({ portalApi: api, PortalApiError: class extends Error {} }))

import { RuleReview } from './RuleReview'

let root: Root; let el: HTMLDivElement; let qc: QueryClient
beforeEach(() => { el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el); qc = new QueryClient(); api.post.mockResolvedValue({}) })
afterEach(() => { act(() => root.unmount()); el.remove(); vi.resetAllMocks() })

const grid = (b: number | null) => ({ amount_bands: [0, 500000], term_bands: [0], rates: { A: [[9], [8.5]], B: [[10], [b]] } })
const version = (no: number, b: number | null) => ({ id: `v${no}`, version_no: no, predicate: { field: 'product', op: 'eq', value: 'mortgage' }, approved_at: null, rejection_note: null,
  action: { grid: grid(b), rate_type: 'fixed', amount: { mode: 'requested' }, term: { mode: 'requested' }, rate_valid_days: 14, fees: [] },
  guardrails: { max_bids_per_day: 5, max_amount_per_day: 1000000 } })
const detail = (now: unknown, was: unknown, over = {}) => ({ rule: { id: 'r1', name: 'Home loans', description: null, status: 'pending_approval', priority: 1 },
  current_version: now, approved_version: was, mine: false, can_approve: true, ...over })
const show = async () => { await act(async () => { root.render(<QueryClientProvider client={qc}><RuleReview id="r1" /></QueryClientProvider>) }); await act(async () => { await new Promise((r) => setTimeout(r)) }) }
const button = (t: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.includes(t))
const press = (t: string) => act(async () => { button(t)!.click() })

it('marks the one price that changes and approves that version', async () => {
  api.get.mockResolvedValue(detail(version(2, 7), version(1, 9.75)))
  await show()
  expect(el.textContent).toContain('What changes from version 1')
  expect([...el.querySelectorAll('s')].map((s) => s.textContent)).toEqual(['9.75%'])
  expect(el.textContent).toContain('1 price changes')
  expect(el.textContent).not.toContain('Most bids a day')
  await press('Show the whole rule')
  expect(el.textContent).toContain('Most bids a day')
  expect(el.querySelectorAll('s')).toHaveLength(0)
  await press('Approve')
  expect(api.post).toHaveBeenCalledWith('/v1/autobid/rules/r1/approve', { version_id: 'v2' })
})

it('shows the old grid too when its bands change', async () => {
  const now = version(2, 7)
  now.action.grid.amount_bands = [0, 750000]
  api.get.mockResolvedValue(detail(now, version(1, 9.75)))
  await show()
  expect(el.textContent).toContain('Until now: % a year')
  expect(el.textContent).toContain('9.75%')
  expect(el.querySelectorAll('s')).toHaveLength(0)
})

it('shows a new rule in full, with where it does not bid', async () => {
  api.get.mockResolvedValue(detail(version(1, null), null))
  await show()
  expect(el.textContent).toContain('What this rule does')
  expect(el.textContent).toContain('Mortgage')
  expect(el.textContent).toContain('No bid')
})

it('does not swap in a version that arrives while reading', async () => {
  api.get.mockResolvedValue(detail(version(2, 7), version(1, 9.75)))
  await show()
  api.get.mockResolvedValue(detail(version(3, 1), version(1, 9.75)))
  await act(async () => { await qc.invalidateQueries(); await new Promise((r) => setTimeout(r)) })
  expect(button('Approve')).toBeUndefined()
  await press('Read version 3')
  await press('Approve')
  expect(api.post).toHaveBeenCalledWith('/v1/autobid/rules/r1/approve', { version_id: 'v3' })
})

it('offers no decision to the person who sent it', async () => {
  api.get.mockResolvedValue(detail(version(1, 9), null, { mine: true, can_approve: false }))
  await show()
  expect(button('Approve')).toBeUndefined()
  expect(el.textContent).toContain('Someone else must approve it')
})
