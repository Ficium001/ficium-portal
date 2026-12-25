import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const get = vi.fn(); const post = vi.fn()
vi.mock('@/shared/lib/portalApi', () => ({ portalApi: { get: (p: string) => get(p), post: (p: string, b: unknown) => post(p, b) }, PortalApiError: class extends Error {} }))
vi.mock('@/shared/hooks/useModuleAccess', () => ({ useModuleAccess: () => ({ allowed: true, isLoading: false }) }))

import InstitutionBids from './InstitutionBids'
import BidDetail from './BidDetail'
import PriceOffer from './PriceOffer'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const soon = new Date(Date.now() + 5 * 86_400_000).toISOString()
const quote = { pricing: 'instalment_loan', fees: [{ label: 'Processing fee', when: 'upfront', amount: 5000 }], upfront_fees: 5000, monthly_fees: 0, monthly_repayment: 8837.11, monthly_total: 8837.11, total_repaid: 2125906.4, cost_of_credit: 1125906.4, apr: 0.0882, apr_label: 'Annual cost', apr_note: 'Every fee counted.' }
const bid = {
  id: 'b1', request_id: 'r1', status: 'submitted', consumer_ref: 'AB12', product_label: 'Home Loan', pricing: 'instalment_loan', currency: 'MUR',
  rate: 0.0875, rate_type: 'fixed', amount_offered: 1000000, term_months: 240, rate_valid_days: 30, fee_structure: { fees: [], quote }, conditions_text: 'Life cover',
  requested_amount: 1000000, requested_term_months: 240, submitted_at: soon, submitted_via: 'portal', accept_by: soon, bid_window_closes_at: soon, updated_at: soon,
  version: 1, can_improve: true, closed_reason: null, withdraw_reason: null, pipeline_id: null, identity_disclosed: false, disclosure: 'named',
}
const req = { request_id: 'r2', consumer_ref: 'CD34', product_code: 'home_loan', product_label: 'Home Loan', pricing: 'instalment_loan', amount: 500000, currency: 'MUR', term_months: 120, max_rate: '9', ficium_risk_tier: 'B', bid_window_closes_at: soon, licensed: true }
const ws = {
  market: { country: 'MU', country_name: 'Mauritius', currency: 'MUR', status: 'live', acceptance_days: 7, max_improvements: 1, default_validity_days: 30, max_validity_days: 180, disclosure: 'bank_choice', late_charges_required: false, reference_required: false },
  can: { price: true, withdraw: true, approve: false }, counts: { to_price: 1, awaiting: 0, live: 1, won: 1, lost: 1 }, win_rate_pct: 50,
  to_price: [req, { ...req, request_id: 'r3', licensed: false }], awaiting: [], live: [bid],
  won: [{ ...bid, id: 'b2', status: 'accepted', pipeline_id: 'p9' }], lost: [{ ...bid, id: 'b3', status: 'rejected', closed_reason: 'another_offer' }],
}

const wait = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)) })
async function open(path: string) {
  const host = document.createElement('div'); document.body.appendChild(host)
  await act(async () => {
    createRoot(host).render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={[path]}><Routes>
          <Route path="/bids" element={<InstitutionBids />} /><Route path="/bids/new/:requestId" element={<PriceOffer />} />
          <Route path="/bids/:bidId" element={<BidDetail />} /><Route path="/bids/:bidId/improve" element={<PriceOffer />} />
        </Routes></MemoryRouter>
      </QueryClientProvider>)
  })
  await wait(); await wait()
  return host
}
const btn = (h: ParentNode, t: string) => [...h.querySelectorAll('button')].find((b) => b.textContent?.includes(t)) as HTMLButtonElement
async function type(h: HTMLElement, label: string, v: string) {
  const el = h.querySelector(`[aria-label="${label}"]`) as HTMLInputElement | HTMLTextAreaElement
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  await act(async () => { Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) })
}

beforeEach(() => {
  document.body.innerHTML = ''; get.mockReset(); post.mockReset()
  get.mockImplementation((p: string) => Promise.resolve(
    p === '/marketplace/workspace' ? ws : p === '/marketplace/bids/b1'
      ? { ...bid, versions: [], allocations: [], benefits: [], waiting: null, can: { improve: true, withdraw: true },
          timeline: [{ at: soon, kind: 'bid.submit', text: 'Asha priced the offer', note: null }] } : []))
})

describe('Bids', () => {
  it('opens on what needs a price, and does not offer to price an unlicensed product', async () => {
    const h = await open('/bids')
    expect(h.querySelector('[role=tab][aria-selected=true]')?.textContent).toContain('To price')
    expect([...h.querySelectorAll('a')].filter((a) => a.textContent?.includes('Price it')).map((a) => a.getAttribute('href'))).toEqual(['/bids/new/r2'])
    expect(h.textContent).toContain('Not licensed')
  })
  it('compares live offers by APR, opens a win in Deals and says why an offer lost', async () => {
    expect((await open('/bids?stage=live')).textContent).toContain('8.82%')
    expect((await open('/bids?stage=won')).querySelector('a[href="/deals/p9"]')).toBeTruthy()
    expect((await open('/bids?stage=lost')).textContent).toContain('Client chose another offer')
  })
})

describe('pricing', () => {
  it('sends exactly the terms that were quoted, once the API finds no problem', async () => {
    post.mockImplementation((p: string) => Promise.resolve(p === '/marketplace/quote'
      ? { problem: null, warnings: ['Look twice.'], terms: { fees: [], quote }, accept_by: soon } : { action_id: 'a', status: 'pending_approval', bid_id: null }))
    const h = await open('/bids/new/r2')
    expect(btn(h, 'Send offer').disabled).toBe(true)
    await type(h, 'Rate, % a year', '8.75'); await wait(420); await wait()
    expect(h.textContent).toContain('8.82%'); expect(h.textContent).toContain('Annual cost: Every fee counted.'); expect(h.textContent).not.toContain('APR'); expect(h.textContent).toContain('Look twice.')
    await act(async () => { btn(h, 'Send offer').click() }); await wait()
    const sent = post.mock.calls.find(([p]) => p === '/marketplace/bids')![1]
    expect(sent).toMatchObject({ request_id: 'r2', rate: 0.0875, amount_offered: 500000, term_months: 120, rate_valid_days: 30 })
    expect(h.textContent).toContain('Sent to a colleague to approve')
  })
  it('will not send while the API has a reason against it', async () => {
    post.mockResolvedValue({ problem: 'Outside your product limits.', warnings: [], terms: { fees: [], quote }, accept_by: soon })
    const h = await open('/bids/new/r2')
    await type(h, 'Rate, % a year', '2'); await wait(420); await wait()
    expect(h.textContent).toContain('Outside your product limits.')
    expect(btn(h, 'Send offer').disabled).toBe(true)
  })
  it('offers the most the client qualifies for, and tells them why it is less', async () => {
    const eligible = { amount: 320000, limited_by: 'income', share: 0.4, asked_share: 0.512 }
    post.mockImplementation((p: string) => Promise.resolve(p === '/marketplace/quote'
      ? { problem: null, warnings: [], terms: { fees: [], quote }, accept_by: soon, eligible, repayment_share: 0.512 } : { action_id: 'a', status: 'pending_approval', bid_id: null }))
    const h = await open('/bids/new/r2')
    expect(h.querySelector('[aria-label="Why you offer less"]')).toBeNull()
    await type(h, 'Rate, % a year', '8.75'); await wait(420); await wait()
    expect(h.textContent).toContain('51.20% of the client’s income'); expect(h.textContent).toContain('Your limit is 40.00%')
    expect(h.textContent).toContain('all repayments take 51.20% of the client’s income')
    await act(async () => { btn(h, 'Offer MUR 320,000').click() }); await wait(420); await wait()
    expect((h.querySelector('[aria-label="Amount"]') as HTMLInputElement).value).toBe('320000')
    expect(h.textContent).toContain('MUR 180,000 less than the client asked')
    expect(h.textContent).not.toContain('they qualify for up to')                 // done: nothing left to suggest
    await act(async () => { btn(h, 'Send offer').click() }); await wait()
    expect(post.mock.calls.find(([p]) => p === '/marketplace/bids')![1]).toMatchObject({
      amount_offered: 320000, counter_reason: 'This is the most we can lend on your income and current repayments.' })
  })
  it('says so when no amount fits', async () => {
    post.mockResolvedValue({ problem: null, warnings: [], terms: { fees: [], quote }, accept_by: soon, eligible: { amount: null, limited_by: 'income', share: 0.4, asked_share: 0.9 } })
    const h = await open('/bids/new/r2')
    await type(h, 'Rate, % a year', '8.75'); await wait(420); await wait()
    expect(h.textContent).toContain('No amount fits your limits')
  })
  it('improves through the improve endpoint without resending what cannot change', async () => {
    post.mockImplementation((p: string) => Promise.resolve(p === '/marketplace/quote'
      ? { problem: null, warnings: [], terms: { fees: [], quote }, accept_by: soon } : { action_id: 'a', status: 'live', bid_id: 'b1' }))
    const h = await open('/bids/b1/improve')
    await type(h, 'Rate, % a year', '8.5'); await wait(420); await wait()
    await act(async () => { btn(h, 'Send better terms').click() }); await wait()
    const [path, body] = post.mock.calls.find(([p]) => p !== '/marketplace/quote')!
    expect(path).toBe('/marketplace/bids/b1/improve')
    expect(Object.keys(body).sort()).toEqual(['amount_offered', 'fee_structure', 'rate', 'rate_valid_days'])
    expect(body.rate).toBe(0.085); expect(h.textContent).toContain('The client sees the better terms now')
  })
})

describe('one offer', () => {
  it('withdraws with a reason', async () => {
    post.mockResolvedValue({ action_id: 'a', status: 'withdrawn' })
    const h = await open('/bids/b1')
    expect(h.textContent).toContain('Asha priced the offer')
    await act(async () => { btn(h, 'Withdraw').click() })
    const note = document.body.querySelector('textarea')!
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note, 'Repriced'); note.dispatchEvent(new Event('input', { bubbles: true })) })
    await act(async () => { btn(document.body, 'Withdraw offer').click() }); await wait()
    expect(post).toHaveBeenCalledWith('/marketplace/bids/b1/withdraw', { reason: 'Repriced' })
  })
})

describe('a client accepted', () => {
  const won = { ...bid, id: 'b1', status: 'accepted', client_name: 'Priya R', answer_due_at: '2099-01-12T19:59:59Z', answer: null, on_hold: false, versions: [], allocations: [], benefits: [], waiting: null, timeline: [], can: { improve: false, withdraw: false, answer: true } }
  const serve = (b: object) => get.mockImplementation((p: string) => Promise.resolve(p === '/marketplace/bids/b1' ? b : { full_name: 'Priya R', revealed_at: soon }))
  const pick = async (h: HTMLElement, label: string) => {
    const l = [...h.querySelectorAll('label')].find((x) => x.textContent?.includes(label))!
    await act(async () => { l.querySelector('input')!.click() })
  }

  it('says no only with a reason, and sends exactly that', async () => {
    serve(won); post.mockResolvedValue({})
    const h = await open('/bids/b1')
    expect(h.textContent).toContain('Answer by Mon 12 Jan')
    expect(h.textContent).toContain('Can you lend to Priya R?')
    expect(btn(h, 'Send answer').disabled).toBe(true)
    await pick(h, 'No, we can’t')
    expect(btn(h, 'Send answer').disabled).toBe(true)
    await pick(h, 'Repayments too high for the income')
    await act(async () => { btn(h, 'Send answer').click() }); await wait()
    expect(post).toHaveBeenCalledExactlyOnceWith('/marketplace/bids/b1/answer', { answer: 'declined', reason: 'repayments_too_high' })
  })

  it('a yes takes no reason', async () => {
    serve(won); post.mockResolvedValue({})
    const h = await open('/bids/b1')
    await pick(h, 'Yes, we’ll go ahead')
    await act(async () => { btn(h, 'Send answer').click() }); await wait()
    expect(post).toHaveBeenCalledExactlyOnceWith('/marketplace/bids/b1/answer', { answer: 'confirmed' })
  })

  it('nothing to answer once answered, or for somebody without the right', async () => {
    serve({ ...won, answer: 'confirmed', money: 'different', money_amount: 280000, can: { improve: false, withdraw: false, answer: false } })
    const h = await open('/bids/b1')
    expect(h.textContent).not.toContain('Can you lend')
    expect(h.textContent).toMatch(/they received MUR 280,000/)
  })

  it('another bank’s client on hold is explained', async () => {
    serve({ ...won, status: 'submitted', on_hold: true, can: { improve: false, withdraw: true, answer: false } })
    expect((await open('/bids/b1')).textContent).toContain('On hold. The client accepted another offer')
  })
})
