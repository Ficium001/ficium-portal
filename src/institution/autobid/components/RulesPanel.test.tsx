/** While a new version is written, the approved one bids: the list says both, and can stop either. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@/shared/lib/portalApi', () => ({ portalApi: api, PortalApiError: class extends Error {} }))

import { RulesPanel } from './RulesPanel'

let root: Root; let el: HTMLDivElement
beforeEach(() => { el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el); api.post.mockResolvedValue({}) })
afterEach(() => { act(() => root.unmount()); el.remove(); vi.resetAllMocks() })

const rule = (over: object) => ({ id: 'r1', name: 'Home loans', description: null, status: 'active', priority: 1, current_version_no: 1, live_version_no: 1, bidding: true, paused: false,
  submitted_by_name: null, approved_by_name: null, approved_at: null, action: null, guardrails: null, products: [], product_ids: [], mine: false, ...over })
const show = async (over: object) => {
  api.get.mockResolvedValue([rule(over)])
  await act(async () => { root.render(<MemoryRouter><QueryClientProvider client={new QueryClient()}><RulesPanel vocabulary={{} as never} /></QueryClientProvider></MemoryRouter>) })
  await act(async () => { await new Promise((r) => setTimeout(r)) })
}
const actions = () => [...el.querySelectorAll('button')].map((b) => b.textContent?.trim()).filter((t) => /^(Pause|Resume|Submit|Edit|New version|Discard|Retire)/.test(t ?? ''))

it('keeps saying a rule is active while its next version is a draft', async () => {
  await show({ status: 'draft', current_version_no: 2 })
  expect(el.textContent).toContain('Active')
  expect(el.textContent).toContain('Version 2 is a draft')
  expect(actions()).toEqual(['Submit', 'Pause', 'Edit', 'Discard version 2'])
  await act(async () => { [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Discard'))!.click() })
  expect(api.post).toHaveBeenCalledWith('/v1/autobid/rules/r1/discard', {})
})

it.each([
  [{ status: 'pending_approval', current_version_no: 2, mine: true }, ['Pause', 'Discard version 2']],
  [{ status: 'rejected', current_version_no: 2, bidding: false, paused: true }, ['Resume', 'Edit', 'Discard version 2', 'Retire']],
  [{ status: 'draft', live_version_no: null, bidding: false }, ['Submit', 'Edit', 'Retire']],
  [{}, ['Pause', 'New version']],
  [{ status: 'retired', bidding: false }, []],
])('offers what fits %j', async (over, expected) => {
  await show(over)
  expect(actions()).toEqual(expected)
})
