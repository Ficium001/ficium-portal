/** The bank's own contact time: what clients are told, who may change it, and what is waiting. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi, describe, it, expect, afterEach, beforeEach } from 'vitest'

const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }))
const who = vi.hoisted(() => ({ role: 'institution_admin' }))
vi.mock('@/shared/lib/portalApi', () => ({ portalApi: api, PortalApiError: class extends Error {} }))
vi.mock('@/shared/lib/ficiumAuth', () => ({ getTokenPayload: () => ({ user_role: who.role }) }))

import { ClientContactTime } from './ClientContactTime'

let root: Root; let el: HTMLDivElement
beforeEach(() => { who.role = 'institution_admin'; el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el) })
afterEach(() => { act(() => root.unmount()); el.remove(); vi.resetAllMocks() })

const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })
async function render(state: unknown) {
  api.get.mockResolvedValue(state)
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await act(async () => { root.render(<QueryClientProvider client={qc}><ClientContactTime /></QueryClientProvider>) })
  await tick()
}
const button = (t: string) => [...el.querySelectorAll('button')].find((b) => b.textContent === t)
async function type(v: string) {
  const i = el.querySelector('input')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(i, v)
    i.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

describe('ClientContactTime', () => {
  it('asks for a change and says it waits for a second person', async () => {
    await render({ days: null, pending: null })
    expect(el.textContent).toContain('No time promised')
    act(() => button('Change')!.click())
    await type('3')
    api.put.mockResolvedValue({ days: null, pending: { days: 3 } })
    act(() => button('Save')!.click())
    await tick()
    expect(api.put).toHaveBeenCalledWith('/institution/client-contact', { days: 3 })
    expect(el.textContent).toContain('second person to approve: within 3 business days')
    expect(button('Change')).toBeUndefined()
  })

  it('takes an empty box as no promise, and refuses anything but 1 to 30', async () => {
    await render({ days: 2, pending: null })
    act(() => button('Change')!.click())
    for (const bad of ['0', '31', '2.5', 'two']) { await type(bad); expect(button('Save')!.disabled, bad).toBe(true) }
    await type('')
    api.put.mockResolvedValue({ days: null, pending: null })
    act(() => button('Save')!.click())
    await tick()
    expect(api.put).toHaveBeenCalledWith('/institution/client-contact', { days: null })
  })

  it('is read-only for everyone but an administrator', async () => {
    who.role = 'member'
    await render({ days: 1, pending: null })
    expect(el.textContent).toContain('Within 1 business day')
    expect(button('Change')).toBeUndefined()
  })
})
