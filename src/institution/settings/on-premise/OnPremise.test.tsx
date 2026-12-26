/** On-premise: what the page says at each step, from no connector to a replaced one, and what it asks for. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@/shared/lib/portalApi', () => ({ portalApi: api, API_URL: 'https://api.test' }))

import { OnPremise, type Connector } from './OnPremise'

const connector = (over: Partial<Connector> = {}): Connector => ({
  id: 'c1', name: 'server-1', status: 'active', fingerprint: '3F2A-91C0', version: '1.0.0', database: 'Oracle 19.0',
  created_at: '2026-12-24T08:00:00Z', approved_at: '2026-12-24T08:20:00Z', ended_at: null, requested_by: 'Ann', approved_by: 'Bob', ended_by: null,
  rejection_note: null, last_seen_at: new Date().toISOString(), online: true, waiting: 0, refused: 0, waiting_since: null, problem: null, ...over,
})

let root: Root; let el: HTMLDivElement; let qc: QueryClient
const flush = async () => { for (let i = 0; i < 5; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)) }) }
beforeEach(() => { el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el) })
afterEach(() => { act(() => root.unmount()); el.remove(); vi.resetAllMocks() })

const answer = (connectors: Connector[], over: object = {}) =>
  api.get.mockResolvedValue({ on_premise: true, available: true, latest_version: '1.0.0', connectors, ...over })
async function render(connectors: Connector[], over: object = {}) {
  answer(connectors, over)
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter([{ path: '/', element: <OnPremise /> }])
  act(() => { root.render(<QueryClientProvider client={qc}><RouterProvider router={router} /></QueryClientProvider>) })
  await flush()
}
const says = () => document.body.textContent ?? ''
const button = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === text)
const press = async (text: string) => { act(() => button(text)!.click()); await flush() }

describe('connecting', () => {
  it('says who does what, then gives a code until a connector has used it', async () => {
    await render([])
    expect(says()).toContain('Another administrator compares')
    expect(document.querySelector('a[href="https://api.test/v1/docs/on-premise"]')).not.toBeNull()
    api.post.mockResolvedValue({ code: 'FIC-AB12', expires_at: new Date(Date.now() + 3_600_000).toISOString() })
    await press('Make a code')
    expect(api.post).toHaveBeenCalledWith('/on-premise/code', {})
    expect(says()).toContain('docker compose run --rm connector enrol FIC-AB12')

    answer([connector({ status: 'pending', approved_at: null, approved_by: null, online: false, last_seen_at: null })])
    await act(async () => { await qc.invalidateQueries() })
    await flush()
    expect(says()).not.toContain('FIC-AB12')
    expect(says()).toContain('3F2A-91C0')
    expect(document.querySelector('a[href="/inbox?section=internal"]')).not.toBeNull()
  })

  it('does not go on showing a code that has ended', async () => {
    await render([])
    api.post.mockResolvedValue({ code: 'FIC-OLD', expires_at: new Date(Date.now() - 1000).toISOString() })
    await press('Make a code')
    expect(says()).not.toContain('FIC-OLD')
    expect(says()).toContain('ended without being used')
  })

  it.each<[string, object, string]>([
    ['a bank whose data Ficium keeps', { on_premise: false }, 'Ficium keeps your bank’s data'],
    ['Ficium is not ready', { available: false }, 'Not ready yet'],
  ])('offers nothing: %s', async (_, over, words) => {
    await render([], over)
    expect(says()).toContain(words)
    expect(document.querySelectorAll('button')).toHaveLength(0)
  })
})

describe('the connector in use', () => {
  it('is well, and can be tested', async () => {
    await render([connector()])
    expect(says()).toContain('Connected')
    expect(document.querySelectorAll('[role=alert]')).toHaveLength(0)
    api.post.mockResolvedValue({ ok: true, problem: null, database: 'Oracle 19.0', version: '1.0.0', ms: 84 })
    await press('Test it')
    expect(says()).toContain('It answered in 84 ms')
    api.post.mockResolvedValue({ ok: false, problem: 'The tables are not there.' })
    await press('Test it')
    expect(says()).toContain('The tables are not there.')
  })

  it.each<[string, Partial<Connector>, string]>([
    ['approved and not started', { online: false, last_seen_at: null }, 'Start it now with docker compose up -d'],
    ['silent', { online: false, last_seen_at: '2026-12-24T08:00:00Z' }, 'Ficium last heard from it'],
    ['behind', { waiting: 3, waiting_since: '2026-12-24T08:00:00Z' }, '3 items on the way to your database'],
    ['stuck', { refused: 1, problem: 'The connector is too old for this.' }, '1 item could not be stored in your database. The connector is too old for this.'],
    ['old', { version: '0.9.0' }, 'Version 1.0.0 is out'],
  ])('is %s', async (_, over, words) => {
    await render([connector(over)])
    expect(says()).toContain(words)
  })

  it('is replaced without losing what was meant for the old one', async () => {
    await render([connector({ id: 'c2', name: 'server-2' }), connector({ status: 'replaced', waiting: 2 })])
    expect(says()).toContain('Keep server-1 running.')
    expect(says()).toContain('2 items sealed for it')
  })

  it('is stopped only after saying what that means', async () => {
    await render([connector()])
    await press('Stop it')
    expect(api.post).not.toHaveBeenCalled()
    expect(says()).toContain('your bank cannot bid')
    api.post.mockResolvedValue({ status: 'stopped' })
    await act(async () => { [...document.querySelectorAll('[role=dialog] button')].find((b) => b.textContent === 'Stop it')!.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
    await flush()
    expect(api.post).toHaveBeenCalledWith('/on-premise/connectors/c1/stop', {})
  })

  it('leaves a trace when it is no longer used', async () => {
    await render([connector({ status: 'stopped', ended_at: '2026-12-25T08:00:00Z', ended_by: 'Ann' }),
      connector({ id: 'c0', name: 'server-0', status: 'rejected', ended_at: '2026-12-23T08:00:00Z', rejection_note: 'Another fingerprint' })])
    expect(says()).toContain('by Ann')
    expect(says()).toContain('Not approved')
    expect(says()).toContain('Another fingerprint')
    expect(button('Make a code')).toBeDefined()
  })
})
