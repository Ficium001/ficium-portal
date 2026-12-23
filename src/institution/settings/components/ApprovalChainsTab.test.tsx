/** Setup › Credit approval: a change that waits for a second administrator says so, and a refusal says why. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { vi, describe, it, expect, afterEach, beforeEach } from 'vitest'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn() }))
vi.mock('@/shared/lib/portalApi', () => ({ portalApi: api, PortalApiError: class extends Error {} }))

import { ApprovalChainsTab } from './ApprovalChainsTab'

let root: Root; let el: HTMLDivElement; let queue: unknown[]
const request = (category: string, label: string, mine: boolean) =>
  ({ id: category + label, action_category: category, resource_label: label, is_mine: mine })
beforeEach(() => {
  queue = []
  el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el)
  api.get.mockImplementation((p: string) => Promise.resolve(
    p.startsWith('/approvals/queue?') ? { items: queue, total: queue.length }
      : p === '/approval-engine/committees' ? [{ id: 'c1', name: 'Credit Committee', quorum_type: 'count', quorum_value: 2, tie_break: 'chair',
        members: [{ id: 's1', member_id: 'u1', role: 'member', is_voting: true, valid_from: '2026-01-01', valid_to: null }] }]
      : p === '/approval-engine/templates' ? [{ id: 't1', name: 'Two people', status: 'active', entity_type: 'facility', stages: [] }] : []))
})
afterEach(() => { act(() => root.unmount()); el.remove(); vi.resetAllMocks() })

const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })
async function open(part: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await act(async () => { root.render(<QueryClientProvider client={qc}><MemoryRouter initialEntries={[`/?tab=${part}`]}><ApprovalChainsTab isAdmin /></MemoryRouter></QueryClientProvider>) })
  await tick(); await tick()
}
const click = async (text: string) => { await act(async () => { [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!.click() }); await tick(); await tick() }

describe('Credit approval setup', () => {
  it('says a removal waits for a second administrator, as soon as it is asked', async () => {
    await open('committees')
    expect(el.textContent).not.toContain('Waiting for a second administrator')
    api.delete.mockImplementation(() => { queue = [request('approval.member_end', 'Credit Committee: Asha', true)]; return Promise.resolve({ status: 'pending_approval', pending: true, action_id: 'a1' }) })
    await click('End')
    expect(api.delete).toHaveBeenCalledWith('/approval-engine/committees/c1/members/s1')
    expect(el.textContent).toContain('Waiting for a second administrator')
    expect(el.textContent).toContain('Take off Credit Committee: Asha (you asked)')
    expect(el.querySelector('a[href="/inbox?section=internal"]')).toBeNull()      // you can't approve your own
  })
  it('shows why the server refused', async () => {
    await open('committees')
    api.delete.mockRejectedValue(new Error('This is already waiting for another administrator to approve it.'))
    await click('End')
    expect(el.textContent).toContain('This is already waiting for another administrator')
  })
  it('shows each part only its own requests, with the way to approve a colleague’s', async () => {
    queue = [request('approval.rule_add', 'Approval rule 10', false), request('approval.cover_add', 'Cover for Ben', false), request('user.create', 'Zoe', false)]
    await open('routing')
    expect(el.textContent).toContain('Add approval rule 10')
    expect(el.textContent).not.toContain('Cover for Ben'); expect(el.textContent).not.toContain('Zoe')
    expect(el.querySelector('a[href="/inbox?section=internal"]')).toBeTruthy()
  })
})
