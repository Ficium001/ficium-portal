import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'

const get = vi.hoisted(() => vi.fn()); const put = vi.hoisted(() => vi.fn())
vi.mock('@/shared/lib/portalApi', () => ({ portalApi: { get, put }, PortalApiError: class extends Error {} }))
import { MyEmails } from './MyEmails'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

it('sends the choice, and says what cannot be switched off', async () => {
  get.mockResolvedValue({ email: 'asha@bank.example', new_requests: 'off' }); put.mockResolvedValue({ email: 'asha@bank.example', new_requests: 'daily' })
  const host = document.body.appendChild(document.createElement('div'))
  await act(async () => { createRoot(host).render(<QueryClientProvider client={new QueryClient()}><MyEmails /></QueryClientProvider>) })
  await vi.waitFor(() => act(async () => { expect(host.textContent).toContain('we always email you') }))
  const select = host.querySelector('select')!
  await act(async () => { select.value = 'daily'; select.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((r) => setTimeout(r, 0)) })
  await vi.waitFor(() => { expect(put).toHaveBeenCalledExactlyOnceWith('/notifications/emails', { new_requests: 'daily' }); expect(select.value).toBe('daily') })
})
