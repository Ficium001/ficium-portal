/**
 * Dual Control (Team & setup) queue: four lifecycle tabs; expired is never pending; your own
 * submissions wait on others and offer no Approve/Reject; counts are the server's.
 */
import { MemoryRouter } from 'react-router-dom'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi, describe, it, expect, afterEach } from 'vitest'
import type { PendingAction, ApprovalQueueState } from '@/institution/types/institution'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@/shared/lib/portalApi', () => {
  class PortalApiError extends Error {
    status: number
    constructor(status: number, message: string) { super(message); this.status = status }
  }
  return { portalApi: api, PortalApiError }
})

import InstitutionDualControl from './InstitutionDualControl'

const HOUR = 3_600_000
const action = (over: Partial<PendingAction>): PendingAction => ({
  id: 'a1b2c3d4-0000-0000-0000-000000000000', action_category: 'user.create',
  action_status: 'pending', maker_id: 'm-other', maker_role: 'maker',
  initiated_at: new Date(Date.now() - 24 * HOUR).toISOString(),
  created_at: new Date(Date.now() - 24 * HOUR).toISOString(),
  expires_at: new Date(Date.now() + 48 * HOUR).toISOString(),
  resource_type: 'members', payload: {}, is_mine: false, ...over,
})

let root: Root
let host: HTMLDivElement
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })

async function render(byState: Partial<Record<ApprovalQueueState, PendingAction[]>>,
  counts = { pending: 0, expired: 0, approved: 0, rejected: 0, needs_me: 0 }) {
  api.get.mockImplementation(async (url: string) => {
    if (url.includes('/queue/counts')) return counts
    const state = /state=(\w+)/.exec(url)![1] as ApprovalQueueState
    const items = byState[state] ?? []
    return { items, total: items.length }
  })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  act(() => { root.render(<QueryClientProvider client={qc}><MemoryRouter><InstitutionDualControl /></MemoryRouter></QueryClientProvider>) })
  for (let i = 0; i < 10; i++) await flush()
}
const tab = (name: string) =>
  [...host.querySelectorAll('[role="tab"]')].find((t) => t.textContent?.startsWith(name)) as HTMLButtonElement
const button = (text: string) =>
  [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)
/** Open the nth request in the list. */
async function row(n = 0) {
  act(() => { ([...host.querySelectorAll('tbody button[aria-expanded]')][n] as HTMLButtonElement).click() })
  await flush()
}
async function open(name: string) {
  act(() => { tab(name).click() })
  for (let i = 0; i < 10; i++) await flush()
}

afterEach(() => { act(() => root.unmount()); host.remove(); api.get.mockReset() })

describe('Dual Control queue', () => {
  it('shows the four lifecycle tabs with the server counts; Pending counts what you can decide', async () => {
    await render({}, { pending: 3, expired: 4, approved: 9, rejected: 1, needs_me: 2 })
    // label and count render as adjacent spans, so textContent has no separator
    expect([...host.querySelectorAll('[role="tab"]')].map((t) => t.textContent?.trim()))
      .toEqual(['Pending2', 'Expired4', 'Authorised9', 'Rejected1'])
  })

  it('pending: Approve and Reject only on items you did not initiate', async () => {
    await render({ pending: [
      action({ id: 'theirs-0000', is_mine: false }),
      action({ id: 'mine-00000', is_mine: true }),
    ] })
    expect(host.textContent).toContain('Needs your decision')
    expect(host.textContent).toContain('Waiting on others')
    // Nothing can be decided from the list itself: the change has to be on screen.
    expect(button('Approve')).toBeUndefined()
    await row(0); await row(1)
    expect(host.textContent).toContain("You can't approve your own action")
    expect([...host.querySelectorAll('button')].filter((b) => b.textContent?.trim() === 'Approve')).toHaveLength(1)
  })

  it('expired items are read-only and say when they expired', async () => {
    await render({ expired: [action({
      action_status: 'expired', expires_at: new Date(Date.now() - 100 * 24 * HOUR).toISOString(),
    })] })
    await open('Expired'); await row()
    expect(host.textContent).toContain('can no longer be approved')
    expect(host.textContent).toMatch(/Expired .* ago/)
    expect(button('Approve')).toBeUndefined()
    expect(button('Reject')).toBeUndefined()
  })

  it('does not raise the "within 4 hours" warning for an expired item', async () => {
    await render({ pending: [], expired: [action({
      action_status: 'expired', expires_at: new Date(Date.now() - HOUR).toISOString(),
    })] })
    expect(host.textContent).not.toContain('within 4 hours')
  })

  it('authorised and rejected show the decision and are read-only', async () => {
    await render({
      approved: [action({ action_status: 'approved', checker_role: 'checker', checked_at: new Date().toISOString() })],
      rejected: [action({ action_status: 'rejected', checker_note: 'Rate too low' })],
    })
    await open('Authorised'); await row()
    expect(host.textContent).toContain('Authorised')
    expect(button('Approve')).toBeUndefined()
    await open('Rejected'); await row()
    expect(host.textContent).toContain('Rejected by a checker: Rate too low')
    expect(button('Reject')).toBeUndefined()
  })

  it('asks the server for the tab you open, scoped to internal', async () => {
    await render({})
    await open('Expired')
    expect(api.get).toHaveBeenCalledWith(expect.stringContaining('/approvals/queue?scope=internal&state=expired'))
  })
})

describe('the approver sees the change before approving', () => {
  it('shows before -> after next to Approve', async () => {
    await render({ pending: [action({
      action_category: 'user.update', resource_label: 'Asha Test',
      payload: { member_id: 'x', field: 'member_role', value: 'checker' },
      change: { rows: [{ field: 'Role', before: 'viewer', after: 'checker' }], described: true },
    })] }, { pending: 1, expired: 0, approved: 0, rejected: 0, needs_me: 1 })
    expect(button('Approve')).toBeUndefined()
    await row()
    expect(button('Approve')).toBeTruthy()
    const table = host.querySelector('section[aria-label="What this changes"]')!
    expect(table.textContent).toContain('Asha Test')
    expect([...table.querySelectorAll(':scope table tbody th, :scope table tbody td')].map((c) => c.textContent?.trim())).toEqual(['Role', 'viewer', 'checker'])
    expect(host.textContent).not.toContain('member_role')   // no raw field names
  })
})

describe('after approving add-user / password reset', () => {
  afterEach(() => api.post.mockReset())

  async function approveWith(category: string, reply: unknown) {
    api.post.mockImplementation(async (url: string) => {
      if (url.endsWith('/approve')) return { ok: true }
      if (reply instanceof Error) throw reply
      return reply
    })
    await render({ pending: [action({ action_category: category })] })
    await row()
    act(() => { button('Approve')!.click() })
    for (let i = 0; i < 10; i++) await flush()
    for (let i = 0; i < 5; i++) {                 // a confirm step, if the card has one
      const confirm = button('Confirm') ?? button('Approve')
      if (!confirm || document.body.textContent?.includes('emailed') || document.body.textContent?.includes('follow-up')) break
      act(() => { confirm.click() }); for (let j = 0; j < 10; j++) await flush()
    }
    return document.body.textContent ?? ''
  }

  it('Keycloak: says the user was emailed and shows no password', async () => {
    const text = await approveWith('user.create', {
      ok: true, created: true, user_id: 'u1', email: 'a@bank.mu', full_name: 'Asha',
      email_sent: true, message: 'We emailed them a link to set their password and authenticator (valid 24 hours).',
    })
    expect(text).toContain('We emailed them a link')
    expect(text).not.toContain('Temporary password')
    expect(api.post).toHaveBeenCalledWith(expect.stringContaining('/provision-user'), {})
  })

  it('Keycloak: an email that did not go out is a warning, not a success', async () => {
    const text = await approveWith('user.reset_password', {
      ok: true, email: 'a@bank.mu', full_name: null, email_sent: false,
      message: 'The reset was approved and they were signed out, but the email could not be sent. Ask for a new reset.',
    })
    expect(text).toContain('could not be sent')
    expect(host.ownerDocument.querySelector('[role="alert"]')).toBeTruthy()
  })

  it('a reply carrying a password is never shown (no password reaches the browser)', async () => {
    const text = await approveWith('user.create', {
      ok: true, created: true, email: 'a@bank.mu', full_name: 'Asha', temp_password: 'Tmp-1234-xyz', email_sent: true,
    })
    expect(text).not.toContain('Tmp-1234-xyz')
  })

  it('a failed follow-up is shown, not swallowed', async () => {
    const text = await approveWith('user.create', Object.assign(new Error('x'), { detail: 'identity service unavailable' }))
    expect(text).toContain('identity service unavailable')
  })
})
