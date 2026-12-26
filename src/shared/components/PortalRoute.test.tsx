/** When Ficium cannot be reached nobody is signed out, and nobody is sent round in circles. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { __resetRefreshCircuitForTests } from '@/shared/lib/ficiumAuth'
import { SESSION_CONTEXT_KEY } from '@/shared/lib/market'
import { portalApi } from '@/shared/lib/portalApi'
import UnifiedLogin from '../pages/UnifiedLogin'
import PortalRoute from './PortalRoute'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const json = (status: number, body: unknown = {}) => () => new Response(JSON.stringify(body), { status })
const ME = '/institutions/me', BANK = json(200, { user_type: 'institution', institution_id: 'i1', approved: true, suspended_at: null })
let host: HTMLElement, root: Root, asked: string[], replies: Record<string, () => Response>
let person = 0   // what was found out about one person is remembered: a new one each time
const times = (path: string) => asked.filter((p) => p === path).length

function signedIn(expiresInMs: number) {
  sessionStorage.setItem('ficium_at', `e30.${btoa(JSON.stringify({ sub: `u${++person}` }))}.sig`)
  sessionStorage.setItem('ficium_at_exp', String(Date.now() + expiresInMs))
  sessionStorage.setItem(SESSION_CONTEXT_KEY, JSON.stringify({ user_role: 'institution_admin', institution_id: 'i1' }))
}
async function open() {
  const router = createMemoryRouter([
    { path: '/login', element: <UnifiedLogin /> },
    { element: <PortalRoute />, children: [{ path: '/dashboard', element: <p>The dashboard</p> }] },
  ], { initialEntries: ['/dashboard'] })
  await act(async () => { root.render(<RouterProvider router={router} />); await new Promise((r) => setTimeout(r, 200)) })
}

beforeEach(() => {
  sessionStorage.clear(); __resetRefreshCircuitForTests()
  asked = []; replies = { [ME]: BANK }
  vi.stubGlobal('fetch', async (url: string) => {
    const path = new URL(url, 'http://portal.test').pathname
    asked.push(path)
    if (!replies[path]) throw new TypeError('Failed to fetch')
    return replies[path]()
  })
  host = document.body.appendChild(document.createElement('div')); root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals() })

it('says so when the API is down, and goes on when it is back', async () => {
  signedIn(300_000)
  replies[ME] = json(503)
  await open()
  expect(host.textContent).toContain('We can’t reach Ficium')
  expect(times(ME)).toBe(1)
  expect(times('/auth/logout')).toBe(0)

  replies[ME] = BANK
  await act(async () => { host.querySelector('button')!.click(); await new Promise((r) => setTimeout(r, 50)) })
  expect(host.textContent).toBe('The dashboard')
})

it('keeps the session when the sign-in service does not answer', async () => {
  signedIn(-1_000)                               // time for a new token, and Keycloak is restarting
  replies['/auth/refresh'] = json(502, { error: 'unavailable' })
  replies['/auth/logout'] = json(204, undefined)
  await open()
  expect(host.textContent).toContain('We can’t reach Ficium')
  expect(times('/auth/logout')).toBe(0)
})

it('uses the token it has while a new one cannot be had', async () => {
  signedIn(30_000)
  replies['/auth/refresh'] = json(502, { error: 'unavailable' })
  await open()
  expect(host.textContent).toBe('The dashboard')
})

it('goes to the sign-in page when the session ends while somebody is working', async () => {
  signedIn(300_000)
  await open()
  expect(host.textContent).toBe('The dashboard')
  replies['/auth/logout'] = () => new Response(null, { status: 204 })
  replies['/auth/refresh'] = json(401, { error: 'no_session' })
  replies['/marketplace/requests'] = json(401)
  await act(async () => { await portalApi.get('/marketplace/requests').catch(() => {}); await new Promise((r) => setTimeout(r, 50)) })
  expect(host.textContent).toContain('Sign in to your bank')
})

it('signs out whoever may not use the portal, and says why', async () => {
  signedIn(300_000)
  replies[ME] = json(403, { detail: 'No access' })
  replies['/auth/logout'] = () => new Response(null, { status: 204 })
  replies['/auth/refresh'] = json(401, { error: 'no_session' })
  await open()
  expect(host.textContent).toContain('has not been provisioned')
  expect(times(ME)).toBe(1)
})
