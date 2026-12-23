/** Webhooks: added and changed with a second administrator, the state in words, the log. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi, describe, it, expect, afterEach, beforeEach } from 'vitest'
import type { InstitutionWebhook, WebhookDelivery, WebhookEventInfo } from '@/institution/types/institution'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }))
vi.mock('@/shared/lib/portalApi', () => ({ portalApi: api }))

import { WebhooksTab, byGroup, defaultEvents, explain, outcome } from './WebhooksTab'

const ev = (key: string, group: string): WebhookEventInfo => ({ key, group, label: key, description: `${key}.` })
const catalog = [
  ev('request.new', 'Marketplace'), ev('bid.accepted', 'Marketplace'), ev('deal.booked', 'Deals'),
  ev('approval.requested', 'Approvals'), ev('esign.completed', 'E-signature'),
]
const HOUR = 3_600_000
const at = (ms: number) => new Date(Date.now() + ms).toISOString()
const hook = (over: Partial<InstitutionWebhook>): InstitutionWebhook => ({
  id: 'w1', label: 'Loan system', endpoint_url: 'https://bank.test/in', event_types: ['bid.accepted'], status: 'active',
  waiting: 0, not_delivered: 0, old_secret_until: null, pending_change: null, paused_reason: null, failing_since: null, last_fired_at: null, rejection_note: null, ...over,
})
const delivery = (over: Partial<WebhookDelivery>): WebhookDelivery => ({
  id: 'd1', event_type: 'bid.accepted', event_id: 'e-1', status: 'delivered', attempts: 1, created_at: at(-HOUR),
  next_retry_at: null, resent_at: null, response_status: 200, response_body: 'ok', ...over,
})

describe('events', () => {
  it('a new endpoint starts with marketplace and deal events; approvals and e-sign are opt-in', () => {
    expect(defaultEvents(catalog)).toEqual(['request.new', 'bid.accepted', 'deal.booked'])
    expect(defaultEvents([])).toEqual([])
  })
  it('groups in the server\'s order', () => {
    expect(byGroup(catalog).map(([g, list]) => [g, list.length])).toEqual([
      ['Marketplace', 2], ['Deals', 1], ['Approvals', 1], ['E-signature', 1]])
  })
})

describe('the state in words', () => {
  it('an endpoint', () => {
    expect(explain(hook({}))).toBeNull()
    expect(explain(hook({ status: 'failing', waiting: 3, failing_since: at(-2 * HOUR - 1000) }))).toContain('First failed 2h ago. 3 events waiting')
    expect(explain(hook({ status: 'paused', paused_reason: 'failing', waiting: 1 }))).toContain('Switched off after 3 days without success. 1 event waiting')
    expect(explain(hook({ status: 'paused', paused_reason: 'admin' }))).toContain('Nothing is sent. 0 events waiting')
    expect(explain(hook({ status: 'rejected', rejection_note: 'Wrong address' }))).toContain('Not approved: Wrong address')
  })
  it('an event', () => {
    expect(outcome(delivery({}), 10)).toBe('Delivered')
    expect(outcome(delivery({ attempts: 4 }), 10)).toBe('Delivered after 4 attempts')
    expect(outcome(delivery({ status: 'retrying', attempts: 3, next_retry_at: at(2 * HOUR + 1000) }), 10)).toBe('Attempt 3 of 10 failed, next one in 2h')
    expect(outcome(delivery({ status: 'failed', attempts: 10 }), 10)).toBe('Not delivered, 10 attempts')
  })
})

describe('WebhooksTab', () => {
  let root: Root; let el: HTMLDivElement
  const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })
  beforeEach(() => { el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el) })
  afterEach(() => { act(() => root.unmount()); el.remove(); vi.resetAllMocks() })

  async function render(hooks: InstitutionWebhook[], log: WebhookDelivery[] = [], isAdmin = true) {
    api.get.mockImplementation((p: string) => Promise.resolve(
      p.endsWith('/events') ? catalog
      : p.includes('/deliveries') ? { total: log.length, max_attempts: 10, deliveries: log }
      : hooks))
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    act(() => { root.render(<QueryClientProvider client={qc}><RouterProvider router={createMemoryRouter([{ path: '/', element: <WebhooksTab isAdmin={isAdmin} /> }])} /></QueryClientProvider>) })
    for (let i = 0; i < 5; i++) await flush()
  }
  const button = (text: string) => [...el.querySelectorAll('button')].filter((b) => b.textContent?.trim().startsWith(text)).at(-1)!
  const click = async (text: string) => { act(() => { button(text).click() }); for (let i = 0; i < 3; i++) await flush() }
  const type = (label: string, value: string) => act(() => {
    const input = el.querySelector<HTMLInputElement>(`[aria-label="${label}"]`)!
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })

  it('adds an endpoint and shows its secret once', async () => {
    await render([])
    await click('Add endpoint')
    type('Name', 'Loan system')
    expect(button('Add endpoint').disabled).toBe(true)
    type('Address', 'https://bank.test/in')
    api.post.mockResolvedValue({ ...hook({ status: 'pending' }), signing_secret: 'whsec_once' })
    await click('Add endpoint')
    expect(api.post).toHaveBeenCalledWith('/webhooks', {
      label: 'Loan system', endpoint_url: 'https://bank.test/in', event_types: ['request.new', 'bid.accepted', 'deal.booked'] })
    expect(el.textContent).toContain('whsec_once')
    act(() => { el.querySelector<HTMLInputElement>('section input[type="checkbox"]')!.click() })
    await click('Done')
    expect(el.textContent).not.toContain('whsec_once')
  })

  it('sends only what changed, and says who decides', async () => {
    await render([hook({})])
    await click('Change')
    expect(button('Ask for approval').disabled).toBe(true)     // nothing changed yet
    expect(el.textContent).toContain('The current settings stay in use until then')
    type('Address', 'https://bank.test/new')
    api.put.mockResolvedValue(hook({}))
    await click('Ask for approval')
    expect(api.put).toHaveBeenCalledWith('/webhooks/w1', { endpoint_url: 'https://bank.test/new' })
  })

  it('shows a change that waits, and no second one meanwhile', async () => {
    await render([hook({ pending_change: [{ field: 'Sends to', before: 'https://bank.test/in', after: 'https://bank.test/new' }] })])
    expect(el.textContent).toContain('Sends to: https://bank.test/in → https://bank.test/new')
    expect(button('Change')).toBeUndefined()
  })

  it('a test shows what the bank\'s server answered', async () => {
    await render([hook({})])
    api.post.mockResolvedValue({ delivered: false, status: 500, answer: 'no database', ms: 80 })
    await click('Send test')
    expect(api.post).toHaveBeenCalledWith('/webhooks/w1/test', {})
    expect(el.textContent).toContain('Your server answered 500 in 80 ms: no database')
  })

  it('pauses and resumes at once', async () => {
    await render([hook({ status: 'paused', paused_reason: 'admin' })])
    api.post.mockResolvedValue(hook({}))
    await click('Resume')
    expect(api.post).toHaveBeenCalledWith('/webhooks/w1/resume', {})
  })

  it('the log says what happens next to each event', async () => {
    await render([hook({})], [delivery({ status: 'retrying', attempts: 2, response_status: 503, response_body: 'busy', next_retry_at: at(5 * 60_000 + 1000) })])
    await click('Log')
    expect(el.textContent).toContain('Attempt 2 of 10 failed, next one in 5m')
    expect(el.textContent).toContain('HTTP 503')
    expect(el.textContent).toContain('busy')
    expect(el.textContent).toContain('e-1')
  })

  it('a waiting endpoint can only be withdrawn', async () => {
    await render([hook({ status: 'pending' })])
    expect(button('Send test')).toBeUndefined()
    api.delete.mockResolvedValue(undefined)
    await click('Withdraw')
    await click('Withdraw')
    expect(api.delete).toHaveBeenCalledWith('/webhooks/w1')
  })

  it('gives a new secret while the old one goes on signing', async () => {
    await render([hook({})])
    await click('New secret')
    api.post.mockResolvedValue({ ...hook({ old_secret_until: at(7 * 24 * HOUR) }), signing_secret: 'whsec_new' })
    await click('Create the new secret')
    expect(api.post).toHaveBeenCalledWith('/webhooks/w1/secret', { keep_old_days: 7 })
    expect(el.textContent).toContain('whsec_new')
  })

  it('ends the old secret early', async () => {
    await render([hook({ old_secret_until: at(5 * 24 * HOUR + 1000) })])
    expect(el.textContent).toContain('The old one ends in 5d')
    api.post.mockResolvedValue(hook({}))
    await click('End it now')
    expect(api.post).toHaveBeenCalledWith('/webhooks/w1/secret/end-old', {})
  })

  it('sends again: everything that was not delivered, or one event', async () => {
    await render([hook({ not_delivered: 4 })], [delivery({ status: 'failed', attempts: 10 })])
    expect(el.textContent).toContain('4 events could not be delivered.')
    api.post.mockResolvedValue({ events: 4 })
    await click('Send again')
    expect(api.post).toHaveBeenCalledWith('/webhooks/w1/resend', { delivery_id: null })
    await click('Log')
    await click('Send again')
    expect(api.post).toHaveBeenLastCalledWith('/webhooks/w1/resend', { delivery_id: 'd1' })
  })

  it('asks the server nothing for people who are not administrators', async () => {
    await render([hook({})], [], false)
    expect(api.get).not.toHaveBeenCalled()
    expect(el.textContent).toContain('For administrators')
  })
})
