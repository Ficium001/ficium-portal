/** A bank writes its own tiers, sees where clients would land, and asks a second person. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi, describe, it, expect, afterEach, beforeEach } from 'vitest'

const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), post: vi.fn() }))
vi.mock('@/shared/lib/portalApi', () => ({ portalApi: api, PortalApiError: class extends Error {} }))

import ClientTiers from './ClientTiers'
import { addTier, conditionWords, removeTier, shownTier, tierReasons, toDraft, toPolicy, type ClientTier, type Policy, type TiersState } from '../lib/tiers'

const POLICY: Policy = {
  tiers: [{ code: 'A', name: 'Private' }, { code: 'B', name: 'Preferred' }, { code: 'C', name: 'Mass market' }],
  criteria: [{ products: ['mortgage'], rules: {
    A: [{ field: 'gross_monthly_income', op: 'gte', value: 150000 }, { field: 'dsr_post_pct', op: 'lte', value: 35 }],
    B: [{ field: 'employment_type', op: 'in', value: ['permanent'] }, { field: 'kyc_verified', op: 'eq', value: true }],
    C: [{ field: 'dsr_post_pct', op: 'between', value: [0, 50] }],
  } }],
}
const STATE: TiersState = {
  live: null, pending: null, can_change: true, ever_set: false, products: ['mortgage', 'personal_loan'], starter: POLICY, used_by: [],
  fields: [
    { field: 'gross_monthly_income', kind: 'num', unit: 'money', label: 'Monthly income' },
    { field: 'dsr_post_pct', kind: 'num', unit: 'pct', label: 'Share of income for repayments, with this loan' },
    { field: 'employment_type', kind: 'str', label: 'Type of contract', options: ['permanent', 'contract'] },
    { field: 'kyc_verified', kind: 'bool', label: 'Identity confirmed' },
  ],
}
const LIVE = { version_no: 2, policy: POLICY, live_from: '2026-12-20T08:00:00Z', approved_by: 'Sha' }

let root: Root; let el: HTMLDivElement
beforeEach(() => { el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el) })
afterEach(() => { act(() => root.unmount()); el.remove(); vi.resetAllMocks() })
const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })
async function render(state: Partial<TiersState> = {}) {
  api.get.mockResolvedValue({ ...STATE, ...state })
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await act(async () => { root.render(<QueryClientProvider client={qc}><MemoryRouter><ClientTiers /></MemoryRouter></QueryClientProvider>) })
  await tick()
}
const button = (t: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === t)
const click = async (t: string) => { await act(async () => { button(t)!.click() }); await tick() }
async function type(label: string, v: string) {
  const i = el.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(i, v)
    i.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

describe('ClientTiers', () => {
  it('starts from the example, and sends it for approval with a reason', async () => {
    await render()
    expect(el.textContent).toContain('You read Ficium’s tier now, A to D')
    await click('Set your own tiers')
    await type('Name of tier A', '')
    await click('Send for approval')
    expect(el.textContent).toContain('Give tier A a name.')
    expect(api.put).not.toHaveBeenCalled()
    await type('Name of tier A', 'Black')
    await type('Reason', 'New credit policy')
    api.put.mockResolvedValue({ pending: true })
    await click('Send for approval')
    const [url, body] = api.put.mock.calls[0]! as [string, { policy: Policy; reason: string }]
    expect(url).toBe('/institution/client-tiers')
    expect(body.reason).toBe('New credit policy')
    expect(body.policy).toEqual({ ...POLICY, tiers: [{ code: 'A', name: 'Black' }, ...POLICY.tiers.slice(1)] })
    expect(el.textContent).toContain('takes effect when a second person approves')
  })

  it('shows where recent clients would land, and why', async () => {
    await render()
    await click('Set your own tiers')
    api.post.mockResolvedValue({ days: 90, requests_checked: 4, unclassified: 1, used_by: [], tiers: POLICY.tiers.map((t, i) => ({ ...t, count: 2 - i })),
      sample: [{ request_id: 'r1', product_label: 'Home Loan', amount: 2000000, currency: 'MUR', was: { source: 'ficium', code: 'C', name: null },
        now: { code: 'B', name: 'Preferred', met: [{ field: 'employment_type', op: 'in', value: ['permanent'], actual: 'permanent' }],
          missed: [{ code: 'A', name: 'Private', failed: [{ field: 'gross_monthly_income', op: 'gte', value: 150000, actual: 80000 }] }] } }] })
    await click('Try on recent requests')
    expect(el.textContent).toContain('Where the last 4 requests would land')
    expect(el.textContent).toContain('C now, Preferred (B) with these rules')
    expect(el.textContent).toContain('Not Private: Monthly income is MUR 80,000, needs at least MUR 150,000.')
    expect(el.textContent).toContain('Clients in no tier get no automatic offer')
    // A changed rule makes the answer old: it goes.
    await type('Name of tier A', 'Black')
    expect(el.textContent).not.toContain('would land')
  })

  it('says a change waits, and offers no second one', async () => {
    await render({ live: LIVE, ever_set: true, pending: { action_id: 'x', policy: null, effect: 'Of 9 requests…', reason: null, maker_name: 'Nam', created_at: '2026-12-26T08:00:00Z' } })
    expect(el.textContent).toContain('Your tiers, version 2')
    expect(el.textContent).toContain('A change waits for a second person')
    expect(button('Change')).toBeUndefined()
    expect(button('Use Ficium’s tier')).toBeUndefined()
  })

  it('is read-only for everyone but an administrator, and names the rules that use the tiers', async () => {
    await render({ live: LIVE, can_change: false, used_by: [{ kind: 'automatic_offer', name: 'Home grid', live: false, tiers: ['A', 'B'] }] })
    expect(button('Change')).toBeUndefined()
    expect(el.textContent).toContain('Automatic offers: Home grid (A, B), not running')
  })

  it('goes back to Ficium’s tier after asking', async () => {
    await render({ live: LIVE })
    await click('Use Ficium’s tier')
    api.put.mockResolvedValue({ pending: true })
    await click('Send for approval')
    expect(api.put).toHaveBeenCalledWith('/institution/client-tiers', { policy: null })
  })
})

describe('the words and the form', () => {
  it('keeps a policy as it was through the form', () => expect(toPolicy(toDraft(POLICY), STATE.fields)).toEqual(POLICY))

  it('moves the letters up when a tier goes, with its rules', () => {
    const p = toPolicy(removeTier(toDraft(POLICY), 0), STATE.fields) as Policy
    expect(p.tiers).toEqual([{ code: 'A', name: 'Preferred' }, { code: 'B', name: 'Mass market' }])
    expect(Object.keys(p.criteria[0]!.rules)).toEqual(['A', 'B'])
    expect(p.criteria[0]!.rules.A).toEqual(POLICY.criteria[0]!.rules.B)
    expect(toPolicy(addTier(toDraft(POLICY)), STATE.fields)).toBe('Give tier D a name.')
  })

  it('refuses an unfinished condition in words', () => {
    const d = toDraft(POLICY)
    d.groups[0]!.rules[0]![0]!.a = 'lots'
    expect(toPolicy(d, STATE.fields)).toBe('Private, monthly income: enter a number.')
    d.groups[0]!.rules[0]![0]!.a = '150,000'
    expect(toPolicy(d, STATE.fields)).toEqual(POLICY)
    d.groups[0]!.rules[1]![0]!.many = []
    expect(toPolicy(d, STATE.fields)).toBe('Preferred, type of contract: choose at least one.')
  })

  it('says a condition and a reason plainly', () => {
    expect(POLICY.criteria[0]!.rules.C!.map(conditionWords)).toEqual(['Share of income for repayments, with this loan: 0% to 50%'])
    expect(POLICY.criteria[0]!.rules.B!.map(conditionWords)).toEqual(['Type of contract: Permanent', 'Identity confirmed: yes'])
    const none: ClientTier = { source: 'bank', code: null, name: null, covered: true, met: [], missed: [{ code: 'A', name: 'Private', failed: [{ field: 'dsr_post_pct', op: 'lte', value: 35, actual: null }] }] }
    expect(tierReasons(none)).toEqual(['No tier fits, so nothing is offered automatically: a person decides.',
      'Not Private: Share of income for repayments, with this loan is not known, needs at most 35%.'])
    expect(shownTier({ client_tier: none, ficium_risk_tier: 'B' })).toBe('In none of your tiers')
    expect(shownTier({ client_tier: { ...none, covered: false } })).toBeNull()
    expect(shownTier({ ficium_risk_tier: 'B' })).toBe('B')
    expect(tierReasons({ source: 'ficium', code: 'A', name: null })).toEqual([])
  })
})
