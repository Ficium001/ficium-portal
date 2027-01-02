/** The Developers pages: what the server is asked, what a person reads, and where a click leads. */
import { act, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiKey, InstitutionWebhook } from '@/institution/types/institution'
import type { ApiCall, Usage, WebhookDelivery } from './api'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn() }))
vi.mock('@/shared/lib/portalApi', () => ({ portalApi: api, API_URL: 'https://api.test' }))

import { ApiCalls, again } from './ApiCalls'
import { CallsChart, scale } from './CallsChart'
import { Events, advice, outcome } from './Events'
import { Overview, needs } from './Overview'
import InstitutionSettings from '../pages/InstitutionSettings'

const HOUR = 3_600_000, DEAL = '77aa4c10-2b9d-4e8f-b1c3-5d6e7f809a1b'
const at = (ms: number) => new Date(Date.now() + ms).toISOString()
const call = (over: Partial<ApiCall>): ApiCall => ({
  id: 1, at: '2026-12-23T08:00:00Z', request_id: 'r-1', title: 'List your bids', docs: '/v1/docs/list-bids', operation: 'list_bids', method: 'GET',
  path: '/v1/bids', status: 200, duration_ms: 12, client_ip: '102.1.2.3', error: null, message: null, means: null, fix: null,
  api_key_id: 'k1', key_label: 'Loan system', key_prefix: 'fic_live_ab12cd34', ...over,
})
const refused = call({
  id: 2, request_id: 'r-2', title: 'Complete a stage', operation: 'advance_pipeline_stage', docs: '/v1/docs/advance-pipeline-stage', method: 'PUT',
  path: `/v1/pipeline/${DEAL}/stages/s1/advance`, status: 403, error: 'missing_scope', message: 'This API key does not have the scope pipeline:write.',
  means: 'The key does not have this permission.', fix: 'Compare `detail` with the key.',
})
const delivery = (over: Partial<WebhookDelivery>): WebhookDelivery => ({
  id: 'd1', webhook_id: 'w1', endpoint: 'Loan system', event_id: 'e-1', event_type: 'bid.accepted', title: 'Bid accepted', status: 'delivered', attempts: 1,
  created_at: at(-HOUR), last_attempt_at: at(-HOUR), next_retry_at: null, resent_at: null, response_status: 200, response_body: 'ok',
  body: { event_id: 'e-1', event_type: 'bid.accepted', loan_id: DEAL }, ...over,
})
const key = (over: Partial<ApiKey>) => ({ id: 'k1', label: 'Loan system', key_prefix: 'fic_live_ab12cd34', status: 'active', expires_at: at(200 * 24 * HOUR), last_used_at: at(-HOUR), replaced_by: null, ...over }) as ApiKey
const hook = (over: Partial<InstitutionWebhook>) => ({ id: 'w1', label: 'Loan system', status: 'active', waiting: 0, not_delivered: 0, paused_reason: null, ...over }) as InstitutionWebhook
const bars = Array.from({ length: 24 }, (_, n) => ({ at: new Date(Date.UTC(2026, 11, 23, 8 + n)).toISOString(), calls: n === 20 ? 40 : 0, failed: n === 20 ? 10 : 0 }))
const usage = (over: Partial<Usage> = {}): Usage => ({
  calls: 40, failed: 10, p95_ms: 250, bar_hours: 1, time_zone: 'Indian/Mauritius', bars,
  errors: [{ error: 'missing_scope', calls: 10, failed: 10, p95_ms: 50, means: 'The key does not have this permission.', fix: 'Create a key that has it.' }],
  operations: [{ operation: 'list_bids', title: 'List your bids', method: 'GET', path: '/v1/bids', calls: 30, failed: 0, p95_ms: 250 }, { operation: '', title: 'Unknown address', method: null, path: null, calls: 10, failed: 10, p95_ms: 50 }],
  keys: [{ api_key_id: 'k1', label: 'Loan system', key_prefix: 'fic_live_ab12cd34', calls: 40, failed: 10, p95_ms: 250 }],
  alert: { enabled: true, percent: 25, failing_since: null }, ...over,
})

let root: Root; let el: HTMLDivElement; let router: ReturnType<typeof createMemoryRouter>
const flush = async (n = 5) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)) }) }
beforeEach(() => { el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el) })
afterEach(() => { act(() => root.unmount()); el.remove(); vi.resetAllMocks() })

async function render(page: ReactElement, answers: Record<string, unknown>, url = '/setup') {
  api.get.mockImplementation((p: string) => {
    const found = Object.entries(answers).find(([start]) => p.startsWith(start))
    return Promise.resolve(typeof found?.[1] === 'function' ? (found[1] as (p: string) => unknown)(p) : found?.[1] ?? [])
  })
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  router = createMemoryRouter([{ path: '/setup', element: page }], { initialEntries: [url] })
  act(() => { root.render(<QueryClientProvider client={qc}><RouterProvider router={router} /></QueryClientProvider>) })
  await flush()
}
const asked = (start: string) => api.get.mock.calls.map(([p]) => p as string).filter((p) => p.startsWith(start)).at(-1)!
const named = (text: string) => [...el.querySelectorAll<HTMLElement>('a, button')].filter((b) => b.textContent?.trim() === text).at(-1)!
const click = async (what: HTMLElement) => { act(() => { what.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })) }); await flush(3) }
const type = async (value: string) => {
  const input = el.querySelector<HTMLInputElement>('input[type="search"]')!
  act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })) })
  act(() => { input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })) })
  await flush()
}
const choose = async (label: string, value: string) => {
  const select = [...el.querySelectorAll('label')].find((l) => l.textContent?.startsWith(label))!.querySelector('select')!
  act(() => { select.value = value; select.dispatchEvent(new Event('change', { bubbles: true })) })
  await flush()
}

describe('API calls', () => {
  const answers = { '/api-keys/calls': { calls: [refused, call({})], next: null }, '/api-keys/usage': usage(), '/api-keys': [key({})] }

  it('a click says why a call failed, what to do, and how to make it again', async () => {
    await render(<ApiCalls />, answers)
    expect(el.querySelectorAll('tbody tr')).toHaveLength(2)
    expect(el.querySelector('dialog')).toBeNull()
    await click(named(`Complete a stage${refused.method} ${refused.path}`))
    const panel = el.querySelector('dialog')!
    for (const text of ['403 missing_scope', 'What went wrong', 'does not have this permission', 'scope pipeline:write', 'What to do', 'Compare detail with the key.', '102.1.2.3', 'r-2', `curl -X PUT 'https://api.test/v1/pipeline/${DEAL}`])
      expect(panel.textContent).toContain(text)
    expect(named('“Complete a stage” in the reference').getAttribute('href')).toBe('https://api.test/v1/docs/advance-pipeline-stage')
    expect(named('What we sent you about this deal').getAttribute('href')).toBe(`/setup?section=institution&tab=events&q=${DEAL}`)
    await click(named('All calls about this deal'))
    expect(asked('/api-keys/calls')).toBe(`/api-keys/calls?q=${DEAL}`)
    expect(el.querySelector('dialog')).toBeNull()
  })

  it('opens as its address says, and keeps what is chosen in it', async () => {
    await render(<ApiCalls />, answers, '/setup?section=institution&tab=api-calls&key=k1&result=failed')
    expect(asked('/api-keys/calls')).toBe('/api-keys/calls?result=failed&key_id=k1')
    await choose('Answer', 'missing_scope')
    expect(asked('/api-keys/calls')).toBe('/api-keys/calls?error=missing_scope&key_id=k1')
    await choose('Call', 'unknown')
    expect(router.state.location.search).toContain('operation=unknown')
    await click(named('Clear'))
    expect(asked('/api-keys/calls')).toBe('/api-keys/calls?')
    expect(router.state.location.search).toBe('?section=institution&tab=api-calls')
  })

  it('a request id opens its call at once', async () => {
    await render(<ApiCalls />, { ...answers, '/api-keys/calls': (p: string) => ({ calls: p.includes('q=r-2') ? [refused] : [refused, call({})], next: null }) })
    await type(' r-2 ')
    expect(asked('/api-keys/calls')).toBe('/api-keys/calls?q=r-2')
    expect(el.querySelector('dialog')?.textContent).toContain('403 missing_scope')
    await click(el.querySelector<HTMLElement>('[aria-label="Close"]')!)
    expect(el.querySelector('dialog')).toBeNull()
  })

  it('goes back in time page by page', async () => {
    let n = 0
    await render(<ApiCalls />, { ...answers, '/api-keys/calls': () => n++ === 0 ? { calls: [call({})], next: { until: '2026-12-23T08:00:00Z', before: 1 } } : { calls: [call({ id: 0, request_id: 'r-0' })], next: null } })
    await click(named('Show older calls'))
    expect(asked('/api-keys/calls')).toBe('/api-keys/calls?until=2026-12-23T08%3A00%3A00Z&before=1')
    expect(el.querySelectorAll('tbody tr')).toHaveLength(2)
    expect(named('Show older calls')).toBeUndefined()
  })

  it('the command is safe to paste, whatever somebody put in the address', () => {
    expect(again({ method: 'GET', path: "/v1/x'; rm -rf ~; echo '$(id)`" })).toBe(
      "curl 'https://api.test/v1/x%27;%20rm%20-rf%20~;%20echo%20%27$(id)%60' \\\n  -H \"Authorization: Bearer $FICIUM_KEY\"")
    expect(again({ method: 'POST', path: '/v1/bids' })).toContain('-d @body.json')
  })
})

describe('Events', () => {
  const failed = delivery({ id: 'd2', event_id: 'e-2', status: 'failed', attempts: 10, response_status: 401, response_body: 'bad signature' })
  const answers = { '/webhooks/deliveries': { deliveries: [failed, delivery({})], next: null }, '/webhooks/events': [{ key: 'bid.accepted', label: 'Bid accepted', group: 'Marketplace', description: '' }], '/webhooks': [hook({})] }

  it('a click shows what was sent and answered, what to do, and sends it again', async () => {
    await render(<Events />, answers)
    await click(el.querySelector<HTMLElement>('tbody th button')!)
    const panel = el.querySelector('dialog')!
    for (const text of ['Not delivered, 10 attempts', 'Your server answered 401: bad signature', 'Check the signing secret', '"loan_id": "' + DEAL]) expect(panel.textContent).toContain(text)
    expect(named('What each field means').getAttribute('href')).toBe('https://api.test/v1/docs/events#bid.accepted')
    expect(named('Your calls about this deal').getAttribute('href')).toBe(`/setup?section=institution&tab=api-calls&q=${DEAL}`)
    api.post.mockResolvedValue({ events: 1 })
    await click(named('Send it again'))
    expect(api.post).toHaveBeenCalledWith('/webhooks/w1/resend', { delivery_id: 'd2' })
    expect(panel.textContent).toContain('on its way again')
  })

  it('a paused endpoint sends nothing, so there is nothing to press', async () => {
    await render(<Events />, { ...answers, '/webhooks': [hook({ status: 'paused' })] })
    await click(el.querySelector<HTMLElement>('tbody th button')!)
    expect(named('Send it again')).toBeUndefined()
    expect(el.textContent).toContain('Resume it to send this again')
  })

  it('asks the server for whole ids only', async () => {
    await render(<Events />, answers, '/setup?state=not_delivered&endpoint=w1')
    expect(asked('/webhooks/deliveries')).toBe('/webhooks/deliveries?result=not_delivered&webhook_id=w1')
    await type('77aa4c')
    expect(el.textContent).toContain('“77aa4c” is not a whole ID')
    expect(asked('/webhooks/deliveries')).not.toContain('77aa4c')
    await type(DEAL)
    expect(asked('/webhooks/deliveries')).toContain(`q=${DEAL}`)
  })

  it('says how it went in words', () => {
    expect(outcome(delivery({}))).toBe('Delivered')
    expect(outcome(delivery({ attempts: 4 }))).toBe('Delivered after 4 attempts')
    expect(outcome(delivery({ status: 'retrying', attempts: 3, next_retry_at: at(2 * HOUR + 1000) }))).toBe('Attempt 3 failed, next one in 2h')
    expect(outcome(delivery({ status: 'failed', attempts: 10 }))).toBe('Not delivered, 10 attempts')
  })
  it('and what to do for each kind of answer', () => {
    const say = (response_status: number | null) => advice({ status: 'retrying', attempts: 1, response_status })
    expect(say(null)).toContain('running'); expect(say(403)).toContain('signing secret'); expect(say(404)).toContain('address')
    expect(say(302)).toContain('final address'); expect(say(503)).toContain('Your server failed'); expect(say(422)).toContain('did not accept')
    expect(advice({ status: 'delivered', attempts: 2, response_status: 200 })).toBeNull()
    expect(advice({ status: 'abandoned', attempts: 0, response_status: null })).toContain('Send it again')
  })
})

describe('API overview', () => {
  const answers = { '/api-keys/usage': usage(), '/api-keys': [key({})], '/webhooks': [hook({})] }
  const since = encodeURIComponent(bars[0]!.at)

  it('every number opens what is behind it', async () => {
    await render(<Overview />, answers)
    for (const text of ['40', '25 % of all', '250 ms', 'All sent', 'missing_scope', 'Create a key that has it.', 'List your bids', '10 failed, 100 %']) expect(el.textContent).toContain(text)
    expect(el.textContent).not.toContain('Connect your first system')
    const to = (text: string) => [...el.querySelectorAll('a')].find((a) => a.textContent?.includes(text))?.getAttribute('href')
    const calls = '/setup?section=institution&tab=api-calls'
    expect(to('Failed')).toBe(`${calls}&result=failed&since=${since}`)
    expect(to('missing_scope')).toBe(`${calls}&error=missing_scope&since=${since}`)
    expect(to('Unknown address')).toBe(`${calls}&operation=unknown&since=${since}`)
    await click(el.querySelector<HTMLElement>('[aria-label^="Thu, 24 Dec, 08:00 to 09:00"], [aria-label*="40 calls"]')!)
    expect(Object.fromEntries(new URLSearchParams(router.state.location.search))).toMatchObject({ tab: 'api-calls', since: bars[20]!.at, until: bars[21]!.at })
  })

  it('another period asks again', async () => {
    await render(<Overview />, answers)
    await click(named('30 days'))
    expect(asked('/api-keys/usage')).toBe('/api-keys/usage?period=month')
  })

  it('takes a bank that has not started by the hand', async () => {
    await render(<Overview />, { ...answers, '/api-keys/usage': usage({ calls: 0, failed: 0, errors: [], operations: [], keys: [] }), '/api-keys': [key({ status: 'pending', last_used_at: null })], '/webhooks': [] })
    expect([...el.querySelectorAll('ol [aria-label="Done"]')]).toHaveLength(1)                     // asked for, not yet approved
    expect(el.textContent).toContain("curl \"https://api.test/v1/requests\"")
    expect(el.textContent).toContain('No calls in this time.')
  })

  it('changes when the bank is told, or switches it off', async () => {
    await render(<Overview />, answers)
    api.put.mockResolvedValue({ enabled: true, percent: 50, failing_since: null })
    await choose('When this share fails', '50')
    expect(api.put).toHaveBeenCalledWith('/api-keys/alert', { enabled: true, percent: 50 })
    api.put.mockResolvedValue({ enabled: false, percent: 50, failing_since: null })
    await choose('When this share fails', 'off')
    expect(api.put).toHaveBeenLastCalledWith('/api-keys/alert', { enabled: false, percent: 50 })
    expect(el.textContent).toContain('Saved')
  })

  it('lists what needs somebody, and nothing else', () => {
    const calm = usage().alert
    expect(needs(calm, [key({})], [hook({})])).toEqual([])
    const list = needs({ ...calm, failing_since: at(-HOUR) }, [key({ expires_at: at(10 * 24 * HOUR - 1000) }), key({ expires_at: at(5 * 24 * HOUR), replaced_by: 'fic_live_new' }), key({ status: 'revoked', expires_at: at(HOUR) })],
      [hook({ status: 'failing', waiting: 3 }), hook({ status: 'paused', paused_reason: 'failing' }), hook({ not_delivered: 1 })])
    expect(list.map((n) => n.text)).toEqual([
      'Your API calls are failing. It started 1h ago.', '“Loan system” is not taking events. 3 events waiting.',
      '“Loan system” was switched off after three days without an answer.', '1 event did not reach “Loan system”.', 'The key “Loan system” stops in 10 days.'])
  })
})

describe('who may see it', () => {
  const access = (is_admin: boolean) => ({ '/members/my-access': { member_id: 'm1', is_admin, member_role: 'maker', modules: [], products: null, departments: [] }, '/institutions/me': null, '/api-keys/usage': usage(), '/api-keys': [key({})], '/webhooks': [] })
  it('administrators only: the server is not even asked for anybody else', async () => {
    await render(<InstitutionSettings />, access(false), '/setup?section=institution&tab=developers')
    expect(el.textContent).toContain('For administrators')
    expect(api.get.mock.calls.filter(([p]) => /^\/(api-keys|webhooks)/.test(p as string))).toEqual([])
  })
  it('an administrator gets the page', async () => {
    await render(<InstitutionSettings />, access(true), '/setup?section=institution&tab=developers')
    expect(el.textContent).toContain('API overview')
    expect(el.textContent).toContain('What fails')
  })
})

describe('the graph', () => {
  it('has a round top whose half is whole', () => {
    expect([0, 3, 5, 11, 41, 999, 14_321].map(scale)).toEqual([2, 4, 10, 20, 100, 1000, 20_000])
  })
  it('on a phone the first tap reads a bar and the second opens it; arrow keys move along', async () => {
    const pick = vi.fn()
    act(() => { root.render(<CallsChart usage={usage()} onPick={pick} />) })
    const bar = el.querySelectorAll<HTMLButtonElement>('[role=group] button')[20]!
    const tap = () => act(() => { bar.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })); bar.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
    const touch = new MouseEvent('pointerdown', { bubbles: true }); Object.defineProperty(touch, 'pointerType', { value: 'touch' })
    act(() => { bar.dispatchEvent(touch); bar.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
    expect(pick).not.toHaveBeenCalled()
    expect(el.textContent).toContain('40 calls, 10 failed')
    act(() => { bar.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
    expect(pick).toHaveBeenCalledTimes(1)
    tap()
    expect(pick).toHaveBeenLastCalledWith(bars[20]!.at, bars[21]!.at)
    act(() => { bar.focus(); bar.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })) })
    expect(document.activeElement?.getAttribute('aria-label')).toContain('0 calls, 0 failed')
  })
})
