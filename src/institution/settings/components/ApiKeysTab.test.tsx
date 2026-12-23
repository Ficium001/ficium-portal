/** API keys: shown once, approved by somebody else, revoked at once, administrators only. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi, describe, it, expect, afterEach, beforeEach } from 'vitest'
import type { ApiKey } from '@/institution/types/institution'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@/shared/lib/portalApi', () => ({ portalApi: api, API_URL: 'https://api.test' }))

import { ApiKeysTab } from './ApiKeysTab'

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString()
const key = (over: Partial<ApiKey>): ApiKey => ({
  id: 'k1', label: 'Loan system', key_prefix: 'fic_live_ab12cd34', scopes: ['bids:write'], status: 'active',
  created_at: inDays(-1), expires_at: inDays(364), revoked_at: null, last_used_at: null, last_used_ip: null,
  rejection_note: null, requested_by: 'Ann', approved_by: 'Bob', revoked_by: null, replaces: null, replaced_by: null, overlap_days: null, ...over,
})
const SCOPES = [
  { key: 'bids:read', label: 'Read bids', description: 'See your own bids.', writes: false },
  { key: 'bids:write', label: 'Place bids', description: 'Send bids.', writes: true },
]

let router: ReturnType<typeof createMemoryRouter>
let root: Root; let el: HTMLDivElement
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })
beforeEach(() => { el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el) })
afterEach(() => { act(() => root.unmount()); el.remove(); vi.resetAllMocks() })

async function render(keys: ApiKey[], isAdmin = true) {
  api.get.mockImplementation((p: string) => Promise.resolve(p.endsWith('/scopes') ? SCOPES : keys))
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  router = createMemoryRouter([{ path: '/', element: <ApiKeysTab isAdmin={isAdmin} /> }, { path: '/elsewhere', element: <p>Elsewhere</p> }])
  act(() => { root.render(<QueryClientProvider client={qc}><RouterProvider router={router} /></QueryClientProvider>) })
  for (let i = 0; i < 5; i++) await flush()
}
const button = (text: string) => [...el.querySelectorAll('button')].filter((b) => b.textContent?.trim() === text).at(-1)!
const click = async (text: string) => { act(() => { button(text).click() }); await flush() }
const type = (label: string, value: string) => act(() => {
  const input = el.querySelector<HTMLInputElement>(`[aria-label="${label}"]`)!
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
})

describe('ApiKeysTab', () => {
  it('creates a key with the chosen scopes and shows it once', async () => {
    await render([])
    await click('Create key')
    expect(button('Create key').disabled).toBe(true)          // no name, nothing chosen
    type('Which system will use it?', ' Loan system ')
    act(() => { el.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[1]!.click() })
    api.post.mockResolvedValue({ ...key({ status: 'pending' }), raw_key: 'fic_live_whole' })
    await click('Create key')
    expect(api.post).toHaveBeenCalledWith('/api-keys', { label: 'Loan system', scopes: ['bids:write'], expires_days: 365 })
    expect(el.textContent).toContain('fic_live_whole')
    expect(el.textContent).toContain('another administrator has approved it in Approvals')
    // Not gone by accident: "Done" waits for the tick, and leaving asks first.
    expect(button('Done').disabled).toBe(true)
    await act(async () => { await router.navigate('/elsewhere') })
    expect(el.textContent).toContain('Have you saved it?')
    expect(el.textContent).toContain('fic_live_whole')
    await click('Cancel')
    act(() => { el.querySelector<HTMLInputElement>('section input[type="checkbox"]')!.click() })
    await click('Done')
    expect(el.textContent).not.toContain('fic_live_whole')
    await act(async () => { await router.navigate('/elsewhere') })
    expect(el.textContent).toContain('Elsewhere')
  })

  it('replaces a key, and says when the old one stops', async () => {
    await render([key({})])
    await click('Replace')
    api.post.mockResolvedValue({ ...key({ id: 'k2', status: 'pending', replaces: 'fic_live_ab12cd34' }), raw_key: 'fic_live_next' })
    await click('Create the new key')
    expect(api.post).toHaveBeenCalledWith('/api-keys/k1/replace', { expires_days: 365, overlap_days: 7 })
    expect(el.textContent).toContain('fic_live_next')
  })

  it('tells who takes over from whom', async () => {
    await render([key({ expires_at: inDays(6.5), replaced_by: 'fic_live_99999999', last_used_at: inDays(-1) }),
      key({ id: 'k2', status: 'pending', replaces: 'fic_live_ab12cd34', overlap_days: 1 })])
    expect(el.textContent).toContain('Stops in 7 days. Switch your system to fic_live_99999999… before then.')
    expect(el.textContent).toContain('which works for 1 day more once this one is approved')
    expect(button('Replace')).toBeUndefined()
    expect(el.querySelector('a[href*="tab=api-calls&key=k1"]')).not.toBeNull()
  })

  it('says what the server refused', async () => {
    await render([key({})])
    await click('Create key')
    type('Which system will use it?', 'X')
    act(() => { el.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[0]!.click() })
    api.post.mockRejectedValue(new Error('A key lasts from 1 day to 1 year.'))
    await click('Create key')
    expect(el.querySelector('[role="dialog"]')!.textContent).toContain('A key lasts from 1 day to 1 year.')
  })

  it('has no approve button: that is for somebody else, in the Inbox', async () => {
    await render([key({ status: 'pending', approved_by: null })])
    expect(el.textContent).toContain('Waiting for approval')
    expect(button('Approve')).toBeUndefined()
    expect(button('Withdraw')).toBeDefined()
  })

  it('asks before revoking, then revokes', async () => {
    await render([key({})])
    await click('Revoke')
    expect(api.post).not.toHaveBeenCalled()
    expect(el.textContent).toContain('refused from its next call')
    api.post.mockResolvedValue({ status: 'revoked' })
    await click('Revoke key')
    expect(api.post).toHaveBeenCalledWith('/api-keys/k1/revoke', {})
    expect(el.querySelector('[role="dialog"]')).toBeNull()
  })

  it('warns before a key ends and keeps ended ones out of the way', async () => {
    await render([key({ expires_at: inDays(9.5) }),
      key({ id: 'k2', label: 'Old', status: 'revoked', revoked_at: inDays(-2), revoked_by: 'Bob' })])
    expect(el.textContent).toContain('Stops in 10 days')
    expect(el.textContent).toContain('1 key no longer in use')
    expect(el.querySelector('details')!.textContent).toContain('Revoked by Bob')
    expect([...el.querySelectorAll('button')].filter((b) => b.textContent === 'Revoke')).toHaveLength(1)
  })

  it('asks the server nothing for people who are not administrators', async () => {
    await render([key({})], false)
    expect(api.get).not.toHaveBeenCalled()
    expect(el.textContent).toContain('For administrators')
  })
})
