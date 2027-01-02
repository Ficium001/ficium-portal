/** The frame: which menu shows, what it marks, and that nothing the person can't open is in it. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'

const s = vi.hoisted(() => ({ perms: [] as string[], role: 'works', badges: {} as Record<string, number> }))
vi.mock('@/shared/lib/portalApi', () => ({
  API_URL: 'https://api.test', PortalApiError: class extends Error {},
  portalApi: { get: async (p: string) => p === '/members/my-access' ? { member_id: 'm1', is_admin: false, member_role: 'maker', modules: s.perms, products: null, departments: [{ key: 'retail', name: 'Retail', role: s.role }] }
    : p === '/institutions/me' ? { name: 'ZZ Bank', approved: true, suspended_at: null, modules: ['marketplace', 'pipeline', 'inst:doctemplates'] }
    : p === '/portal/badges' ? s.badges : null },
}))
vi.mock('@/shared/lib/ficiumAuth', () => ({ getTokenPayload: () => ({ display_name: 'Asha Ramdin', email: 'asha@zz.mu' }), hasSession: () => true, signOut: vi.fn() }))
vi.stubGlobal('fetch', async () => ({ ok: true }))
import PortalShell from './PortalShell'

let root: Root, host: HTMLDivElement
async function at(path: string) {
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await act(async () => root.render(<QueryClientProvider client={qc}><MemoryRouter initialEntries={[path]}><Routes><Route element={<PortalShell />}><Route path="*" element={<p>Page body</p>} /></Route></Routes></MemoryRouter></QueryClientProvider>))
  for (let i = 0; i < 6; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
}
const menu = () => host.querySelector('aside nav')!
const links = () => [...menu().querySelectorAll('a')].map((a) => a.textContent)
afterEach(() => { act(() => root.unmount()); host.remove(); s.perms = []; s.role = 'works'; s.badges = {}; localStorage.clear() })

describe('PortalShell', () => {
  it('shows only the pages the person may open, with what waits, and marks the current one', async () => {
    s.perms = ['inst:dashboard', 'inst:bid_approval', 'inst:marketplace', 'inst:bids']; s.badges = { pending_bid_actions: 3 }
    await at('/bids/new/r1')
    expect(links()).toEqual(['Dashboard', 'Requests', 'Bids', 'Messages', 'Offers to clients3'])
    expect(menu().querySelector('[aria-current=page]')?.textContent).toBe('Bids')
    expect(host.querySelector('[aria-label="Where you are"]')?.textContent).toContain('Details')
    expect(host.textContent).not.toContain('Setup')
  })
  it('team, access and developers are in the main menu, on every page', async () => {
    s.perms = ['inst:dashboard', 'inst:settings', 'inst:team']
    await at('/dashboard')
    const shown = [...menu().querySelectorAll('ul:not([hidden]) a')].map((a) => a.textContent)
    expect(shown).toEqual(['Dashboard', 'Setup', 'People and departments', 'Sign-in security', 'API overview', 'API calls', 'Events', 'API keys', 'Webhooks', 'Test requests'])
    const heads = [...menu().querySelectorAll('button')].map((b) => `${b.textContent} ${b.getAttribute('aria-expanded')}`)
    expect(heads).toEqual(['People and access true', 'Developers true', 'Rules and approvals false', 'Your bank false'])
    expect(links()).not.toContain('Audit log')
  })
  it('my team is for whoever checks or leads, and my account says which departments I am in', async () => {
    s.perms = ['inst:dashboard']; s.role = 'head'
    await at('/dashboard')
    expect(links()).toEqual(['Dashboard', 'My team'])
    act(() => host.querySelector<HTMLButtonElement>('[aria-label="Your account"]')!.click())
    expect(host.textContent).toContain('Retail')
  })
  it('a folded group opens when the page is in it', async () => {
    s.perms = ['inst:dashboard', 'inst:settings']
    await at('/setup?section=institution&tab=plan')
    expect(menu().querySelector('[aria-current=page]')?.textContent).toBe('Plan and usage')
    expect(menu().querySelector('[aria-current=page]')?.closest('ul')?.hidden).toBe(false)
  })
  it('groups fold, and the one holding the current page stays open', async () => {
    s.perms = ['inst:dashboard', 'inst:marketplace', 'inst:pipeline']
    await at('/marketplace')
    const head = (t: string) => [...menu().querySelectorAll('button')].find((b) => b.textContent === t)!
    act(() => head('Deals').click()); act(() => head('Marketplace').click())
    expect(head('Deals').getAttribute('aria-expanded')).toBe('false')
    expect(head('Marketplace').getAttribute('aria-expanded')).toBe('true')
  })
  it('Ctrl K finds a page', async () => {
    s.perms = ['inst:dashboard', 'inst:settings']
    await at('/dashboard')
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true })) })
    const box = host.querySelector<HTMLInputElement>('[role=combobox]')!
    act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(box, 'api'); box.dispatchEvent(new Event('input', { bubbles: true })) })
    expect(host.querySelector('[role=option]')?.textContent).toContain('API overview')
  })
})
