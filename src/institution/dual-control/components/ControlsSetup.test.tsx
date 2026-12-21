/**
 * Setup › Controls: locked rows can't be switched, switching off asks for a
 * second admin, switching on is immediate, waiting rows offer "Keep on",
 * non-admins see the switches read-only.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi, describe, it, expect, afterEach, beforeEach } from 'vitest'
import type { FourEyesControl } from '../types'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@/shared/lib/portalApi', () => {
  class PortalApiError extends Error {
    status: number
    constructor(status: number, message: string) { super(message); this.status = status }
  }
  return { portalApi: api, PortalApiError }
})

import { ControlsSetup } from './ControlsSetup'

const row = (over: Partial<FourEyesControl>): FourEyesControl => ({
  category: 'benefit.create', label: 'Add a benefit', screen: 'Setup › Products',
  locked: false, locked_reason: null, enabled: true, can_change: true,
  changed_at: null, pending_disable_action_id: null, ...over,
})

let root: Root
let host: HTMLDivElement
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })

async function render(rows: FourEyesControl[]) {
  api.get.mockResolvedValue(rows)
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  act(() => { root.render(<QueryClientProvider client={qc}><ControlsSetup /></QueryClientProvider>) })
  for (let i = 0; i < 10; i++) await flush()
}
const sw = (label: string) =>
  host.querySelector(`[role="switch"][aria-label="Four-eyes for ${label}"]`) as HTMLButtonElement
const button = (text: string) =>
  [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)

beforeEach(() => { api.get.mockReset(); api.post.mockReset() })
afterEach(() => { act(() => root.unmount()); host.remove() })

describe('ControlsSetup', () => {
  it('shows locked controls as on, disabled, with the reason', async () => {
    await render([row({ category: 'user.create', label: 'Add a user', locked: true,
      locked_reason: 'Who can access the bank’s portal always needs a second person.' })])
    expect(sw('Add a user').getAttribute('aria-checked')).toBe('true')
    expect(sw('Add a user').disabled).toBe(true)
    expect(host.textContent).toContain('always needs a second person')
  })

  it('switching off asks for confirmation, then sends it to a second admin', async () => {
    api.post.mockResolvedValue({ status: 'pending_approval' })
    await render([row({})])
    act(() => { sw('Add a benefit').click() })
    expect(api.post).not.toHaveBeenCalled()
    act(() => { button('Send for approval')!.click() })
    await flush()
    expect(api.post).toHaveBeenCalledWith('/controls/four-eyes/benefit.create/disable', {})
  })

  it('switching on applies immediately', async () => {
    api.post.mockResolvedValue({ enabled: true })
    await render([row({ enabled: false })])
    act(() => { sw('Add a benefit').click() })
    await flush()
    expect(api.post).toHaveBeenCalledWith('/controls/four-eyes/benefit.create/enable', {})
  })

  it('a waiting switch-off can be withdrawn with "Keep on"', async () => {
    api.post.mockResolvedValue({ enabled: true })
    await render([row({ pending_disable_action_id: 'a1' })])
    expect(sw('Add a benefit').disabled).toBe(true)
    expect(host.textContent).toContain('waiting for a second admin')
    act(() => { button('Keep on')!.click() })
    await flush()
    expect(api.post).toHaveBeenCalledWith('/controls/four-eyes/benefit.create/enable', {})
  })

  it('non-admins see the switches read-only', async () => {
    await render([row({ can_change: false })])
    expect(sw('Add a benefit').disabled).toBe(true)
    expect(host.textContent).toContain('Only institution admins can change controls')
  })

  const tick = (label: string) =>
    host.querySelector(`input[type="checkbox"][aria-label="${label}"]`) as HTMLInputElement
  const startsWith = (text: string) =>
    [...document.querySelectorAll('button')].find((b) => b.textContent?.trim().startsWith(text))

  const MIXED = [
    row({}),
    row({ category: 'benefit.update', label: 'Change a benefit' }),
    row({ category: 'deal.stage_approve', label: 'Approve a deal stage', screen: 'Deals' }),
    row({ category: 'user.create', label: 'Add a user', screen: 'Setup › Users', locked: true,
          locked_by: 'platform', locked_reason: 'Always needs a second person.' }),
    row({ category: 'bid.submit', label: 'Submit a bid', screen: 'Marketplace', locked: true,
          locked_by: 'ficium', locked_reason: 'Locked on for your bank by Ficium: pilot terms' }),
    row({ category: 'bid.withdraw', label: 'Withdraw a bid', screen: 'Bids', enabled: false }),
  ]

  it('select all ticks only what can be switched off, and sends ONE request', async () => {
    api.post.mockResolvedValue({ status: 'pending_approval', action_id: 'a9' })
    await render(MIXED)
    act(() => { tick('Select all').click() })
    expect(tick('Select Add a user').disabled).toBe(true)          // platform-locked
    expect(tick('Select Submit a bid').disabled).toBe(true)        // locked by Ficium
    expect(tick('Select Withdraw a bid').disabled).toBe(true)      // already off
    act(() => { startsWith('Switch off selected (3)')!.click() })
    expect(document.body.textContent).toContain('Add a benefit · Change a benefit · Approve a deal stage')
    act(() => { button('Send for approval')!.click() })
    await flush()
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(api.post).toHaveBeenCalledWith('/controls/four-eyes/disable',
      { categories: ['benefit.create', 'benefit.update', 'deal.stage_approve'] })
  })

  it('a screen\'s tick box selects that screen only; unticking one leaves the rest', async () => {
    api.post.mockResolvedValue({ status: 'pending_approval', action_id: 'a9' })
    await render(MIXED)
    act(() => { tick('Select all in Setup › Products').click() })
    act(() => { tick('Select Change a benefit').click() })
    act(() => { startsWith('Switch off selected (1)')!.click() })
    act(() => { button('Send for approval')!.click() })
    await flush()
    expect(api.post).toHaveBeenCalledWith('/controls/four-eyes/disable', { categories: ['benefit.create'] })
  })

  it('turn all on switches every control back on', async () => {
    api.post.mockResolvedValue({ enabled: ['bid.withdraw'] })
    await render(MIXED)
    expect(host.textContent).toContain('6 controls · 5 on · 1 off')
    act(() => { startsWith('Turn all on')!.click() })
    act(() => { [...document.querySelectorAll('button')].filter((b) => b.textContent?.trim() === 'Turn all on').pop()!.click() })
    await flush()
    expect(api.post).toHaveBeenCalledWith('/controls/four-eyes/enable-all', {})
    expect(host.textContent).toContain('on again for 1 action')
  })

  it('a control locked by Ficium says so', async () => {
    await render(MIXED)
    expect(host.textContent).toContain('Set by Ficium')
    expect(host.textContent).toContain('pilot terms')
    expect(sw('Submit a bid').disabled).toBe(true)
  })

  it('non-admins get no tick boxes or bulk buttons', async () => {
    await render([row({ can_change: false })])
    expect(tick('Select all')).toBeNull()
    expect(startsWith('Turn all on')).toBeUndefined()
  })
})
