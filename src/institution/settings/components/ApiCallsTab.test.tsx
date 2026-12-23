/** The call log: what the server is asked, and what a person reads. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi, describe, it, expect, afterEach, beforeEach } from 'vitest'
import type { ApiCall, ApiCallPage } from '@/institution/types/institution'

const api = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('@/shared/lib/portalApi', () => ({ portalApi: api, API_URL: 'https://api.test' }))

import { ApiCallsTab } from './ApiCallsTab'

const call = (over: Partial<ApiCall>): ApiCall => ({
  id: 1, at: '2026-12-23T08:00:00Z', request_id: 'r-1', method: 'GET', path: '/v1/bids', status: 200, duration_ms: 12,
  client_ip: '102.1.2.3', error: null, message: null, api_key_id: 'k1', key_label: 'Loan system', key_prefix: 'fic_live_ab12cd34', ...over,
})

let root: Root; let el: HTMLDivElement
const flush = async () => { for (let i = 0; i < 5; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)) }) }
beforeEach(() => { el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el) })
afterEach(() => { act(() => root.unmount()); el.remove(); vi.resetAllMocks() })

async function render(pages: ApiCallPage[], { isAdmin = true, url = '/' } = {}) {
  let n = 0
  api.get.mockImplementation((p: string) => Promise.resolve(p.startsWith('/api-keys/calls') ? pages[Math.min(n++, pages.length - 1)] : []))
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter([{ path: '/', element: <ApiCallsTab isAdmin={isAdmin} /> }], { initialEntries: [url] })
  act(() => { root.render(<QueryClientProvider client={qc}><RouterProvider router={router} /></QueryClientProvider>) })
  await flush()
}
const asked = () => api.get.mock.calls.map(([p]) => p as string).filter((p) => p.startsWith('/api-keys/calls')).at(-1)!

describe('ApiCallsTab', () => {
  it('says why a call failed and gives its request id', async () => {
    await render([{ calls: [call({ status: 403, error: 'missing_scope', message: 'This API key does not have the scope bids:write.' })], next: null }])
    for (const text of ['403', 'GET /v1/bids', 'missing_scope', 'does not have the scope', 'Loan system', 'from 102.1.2.3', 'r-1'])
      expect(el.textContent).toContain(text)
  })

  it('searches on the server and opens on one key from a link', async () => {
    await render([{ calls: [], next: null }], { url: '/?key=k1' })
    expect(asked()).toBe('/api-keys/calls?result=all&key_id=k1')
    expect(el.textContent).toContain('No call matches')
    act(() => {
      const input = el.querySelector<HTMLInputElement>('input[type="search"]')!
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, ' r-1 ')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    act(() => { el.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    await flush()
    expect(asked()).toBe('/api-keys/calls?result=all&key_id=k1&q=r-1')
  })

  it('goes back in time page by page', async () => {
    await render([{ calls: [call({})], next: { until: '2026-12-23T08:00:00Z', before: 1 } }, { calls: [call({ id: 0, request_id: 'r-0' })], next: null }])
    act(() => { [...el.querySelectorAll('button')].find((b) => b.textContent === 'Show older calls')!.click() })
    await flush()
    expect(asked()).toContain('until=2026-12-23T08%3A00%3A00Z&before=1')
    expect(el.querySelectorAll('li')).toHaveLength(2)
    expect(el.textContent).not.toContain('Show older calls')
  })

  it('asks the server nothing for people who are not administrators', async () => {
    await render([{ calls: [], next: null }], { isAdmin: false })
    expect(api.get).not.toHaveBeenCalled()
  })
})
