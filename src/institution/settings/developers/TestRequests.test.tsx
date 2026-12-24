/** Test requests: what a test says about itself, who may answer it, and what is sent. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@/shared/lib/portalApi', () => ({ portalApi: api, API_URL: 'https://api.test' }))

import { TestRequests, answers, standing, type TestRequest } from './TestRequests'

const test = (over: Partial<TestRequest> = {}): TestRequest => ({
  id: 'r1', consumer_ref: 'TEST-A1B', product_label: 'Home loan', amount: 3_000_000, currency: 'MUR', term_months: 240, ficium_risk_tier: 'A',
  created_at: '2026-12-24T08:00:00Z', bid_window_closes_at: '2026-12-27T08:00:00Z', status: 'bidding', bid_id: null, bid_status: null, rate: null,
  submitted_via: null, bid_waiting: false, loan_id: null, deal_status: null, core_reference: null, ...over,
})
const offered = { bid_id: 'b1', bid_status: 'submitted', rate: 0.0875, submitted_via: 'portal' }

let root: Root; let el: HTMLDivElement
const flush = async () => { for (let i = 0; i < 5; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)) }) }
beforeEach(() => { el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el) })
afterEach(() => { act(() => root.unmount()); el.remove(); vi.resetAllMocks() })

async function render(requests: TestRequest[], over: object = {}) {
  api.get.mockResolvedValue({ available: true, products: [{ product_type: 'mortgage', label: 'Home loan' }], requests, ...over })
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter([{ path: '/', element: <TestRequests /> }])
  act(() => { root.render(<QueryClientProvider client={qc}><RouterProvider router={router} /></QueryClientProvider>) })
  await flush()
}
const button = (text: string) => [...el.querySelectorAll('button')].find((b) => b.textContent === text)

describe('where a test stands', () => {
  it.each<[string, Partial<TestRequest>, string, string[]]>([
    ['new', {}, 'Waiting for your offer', ['cancel']],
    ['with an approver', { bid_waiting: true }, 'Your offer waits for approval', ['cancel']],
    ['offered', offered, 'You offered 8.75%. Answer as the client', ['accept', 'reject', 'cancel']],
    ['offered by a rule', { ...offered, submitted_via: 'autobid' }, 'Autobid offered 8.75%. Answer as the client', ['accept', 'reject', 'cancel']],
    ['offered, window over', { ...offered, status: 'closed' }, 'You offered 8.75%. Answer as the client', ['accept', 'reject', 'cancel']],
    ['missed', { status: 'closed' }, 'Closed without an offer', ['cancel']],
    ['refused', { ...offered, bid_status: 'rejected', status: 'cancelled' }, 'Offer rejected', []],
    ['a deal', { ...offered, bid_status: 'accepted', status: 'accepted', loan_id: 'd1', deal_status: 'active' }, 'Accepted, deal under way', []],
    ['booked', { ...offered, status: 'accepted', loan_id: 'd1', deal_status: 'completed', core_reference: 'LN-1' }, 'Booked as LN-1', []],
  ])('%s', (_, over, words, can) => {
    expect(standing(test(over))).toBe(words)
    expect(answers(test(over))).toEqual(can)
  })
})

describe('the page', () => {
  it('makes one with the usual figures', async () => {
    await render([])
    expect(el.textContent).toContain('No test yet')
    api.post.mockResolvedValue({ id: 'r1' })
    await act(async () => { button('Make a test request')!.closest('form')!.requestSubmit() })
    await flush()
    expect(api.post).toHaveBeenCalledWith('/test-requests', { product_type: 'mortgage', profile: 'average', amount: null, term_months: null })
    expect(el.textContent).toContain('It is in Requests now')
  })

  it('answers as the client, and says why it could not', async () => {
    await render([test(offered)])
    api.post.mockRejectedValue(new Error('This offer can no longer be accepted: it has lapsed.'))
    act(() => button('Accept')!.click())
    await flush()
    expect(api.post).toHaveBeenCalledWith('/test-requests/r1/answer', { answer: 'accept' })
    expect(el.textContent).toContain('it has lapsed')
    expect(el.querySelector('a[href="/bids/b1"]')).not.toBeNull()
  })

  it('leads to pricing it first', async () => {
    await render([test()])
    expect(el.querySelector('a[href="/bids/new/r1"]')).not.toBeNull()
    expect(button('Accept')).toBeUndefined()
  })

  it('is not offered where clients are real', async () => {
    await render([], { available: false, products: [] })
    expect(el.textContent).toContain('Not available here')
    expect(button('Make a test request')).toBeUndefined()
  })
})
