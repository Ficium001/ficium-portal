/**
 * The dashboard's state comes from the same source as the "not live yet" banner, so the two never
 * contradict each other, and each part shows only to people who may open the page behind it.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi, describe, it, expect, afterEach } from 'vitest'

const s = vi.hoisted(() => ({ live: true as boolean | undefined, can: null as string[] | null, badges: {} as Record<string, number>, people: [] as unknown[], events: [] as unknown[] }))
vi.mock('@/institution/hooks/useLive', () => ({ useLive: () => ({ live: s.live }) }))
vi.mock('@/shared/hooks/useModuleAccess', () => ({
  useModulesAccess: (keys: readonly string[]) => ({ isLoading: false, allowed: Object.fromEntries(keys.map((k) => [k, !s.can || s.can.includes(k)])) }),
}))
vi.mock('@/shared/lib/portalApi', () => ({
  portalApi: { get: async (p: string) => {
    if (p.startsWith('/v1/autobid')) throw new Error('not licensed')
    return p === '/portal/badges' ? s.badges : p.startsWith('/members?') ? s.people : p.startsWith('/audit') ? s.events : []
  } },
  PortalApiError: class extends Error {},
}))
vi.mock('@/shared/lib/ficiumAuth', () => ({ getTokenPayload: () => ({ display_name: 'Asha Ramdin' }) }))

import InstitutionDashboard from './InstitutionDashboard'

let root: Root
let host: HTMLDivElement
async function render() {
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await act(async () => { root.render(<QueryClientProvider client={qc}><MemoryRouter><InstitutionDashboard /></MemoryRouter></QueryClientProvider>) })
  for (let i = 0; i < 5; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
  return host.textContent ?? ''
}
afterEach(() => { act(() => root.unmount()); host.remove(); s.live = true; s.can = null; s.badges = {}; s.people = []; s.events = [] })

describe('dashboard', () => {
  it('a live bank: marketplace open, newest requests, greets the signed-in person', async () => {
    const t = await render()
    expect(t).toContain('Marketplace open'); expect(t).toContain('Newest requests'); expect(t).toContain(', Asha')
    expect(t).toContain('Nothing is waiting for you.')
  })
  it('a bank that is not live never says the marketplace is open, and shows what to do first', async () => {
    s.live = false
    const t = await render()
    expect(t).not.toContain('Marketplace open'); expect(t).not.toContain('Newest requests')
    expect(t).toContain('Setting up'); expect(t).toContain('Upload compliance documents')
  })
  it('while loading it claims neither', async () => {
    s.live = undefined
    const t = await render()
    expect(t).not.toContain('Marketplace open'); expect(t).not.toContain('Setting up')
  })
  it('lists what waits, each leading to its page', async () => {
    s.badges = { pending_bid_actions: 2, client_messages: 1, awaiting_booking: 1 }
    const t = await render()
    expect(t).toContain('2 requests wait for a second person in Offers to clients')
    expect(t).toContain('1 client is waiting for an answer')
    expect(t).toContain('1 finished deal is not booked in your core system yet')
    expect(host.querySelector('a[href="/inbox?section=bids"]')).toBeTruthy()
  })
  it('an administrator without the marketplace sees people and activity, and nothing about offers', async () => {
    s.can = ['inst:team', 'inst:audit', 'inst:dual_control']
    s.badges = { pending_internal: 1, client_messages: 4 }
    s.people = [{ id: 'm1', active: true, departments: [] }, { id: 'm2', active: true, departments: [{ key: 'retail', name: 'Retail', role: 'works' }] }, { id: 'm3', active: true, is_admin: true, departments: [] }, { id: 'm4', active: false, departments: [] }]
    s.events = [{ id: 'e1', event_label: 'user.login', outcome: 'success', created_at: new Date().toISOString() }]
    const t = await render()
    expect(t).toContain('1 request waits for a second person in Team and setup')
    expect(t).toContain("1 person is in no department, so they can't open anything")
    expect(t).toContain('Latest activity')
    expect(t).not.toContain('waiting for an answer'); expect(t).not.toContain('Newest requests'); expect(t).not.toContain('Live offers')
  })
})
