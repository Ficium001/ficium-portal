/** Editing a workflow: a draft, sent whole as one request that another administrator approves. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), post: vi.fn() }))
const who = vi.hoisted(() => ({ role: 'institution_admin' }))
vi.mock('@/shared/lib/portalApi', () => ({ portalApi: api, PortalApiError: class extends Error {} }))
vi.mock('@/shared/lib/ficiumAuth', () => ({ getTokenPayload: () => ({ user_role: who.role }) }))
vi.mock('@/institution/hooks/useInstitution', () => ({
  useProducts: () => ({ data: [{ code: 'home_loan', label: 'Home Loan' }, { code: 'deposit', label: 'Deposit' }] }),
}))
vi.mock('@/shared/hooks/useModuleAccess', () => ({ useModuleAccess: () => ({ allowed: false, isLoading: false }) }))
import { Workflows } from './Workflows'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const doc = (id: string, name: string) => ({ id, name, description: null, provided_by: 'borrower', mandatory: true, document_type: 'payslip', max_age_days: 90 })
const stage = (id: string, label: string, over = {}) => ({
  id, stage_key: 'custom', label, description: null, sla_hours: 48, requires_maker_checker: false, approval_route: false,
  department: null, alongside: false, only_when: null,
  decision_source: 'internal', borrower_label: null, borrower_visible: true, documents: [] as unknown[], ...over })
const flow = () => ({
  id: 'w1', version: 'v'.repeat(32), product_code: 'home_loan', product_label: 'Home Loan', is_default: false,
  name: 'Home Loan', description: null, is_active: true, documents: [],
  stages: [stage('s1', 'Papers', { documents: [doc('d1', 'Payslips')] }), stage('s2', 'Credit', { approval_route: true }), stage('s3', 'Payout')] })
const row = (over = {}) => ({
  id: 'w1', name: 'Home Loan', product_code: 'home_loan', product_label: 'Home Loan', is_default: false, is_active: true, stage_count: 3,
  waiting_id: null, asked_by: null, asked_by_me: null, last_changed_at: null, last_changed_by: null, last_approved_by: null, ...over })

let root: Root; let el: HTMLDivElement
beforeEach(() => { who.role = 'institution_admin'; el = document.body.appendChild(document.createElement('div')); root = createRoot(el) })
afterEach(() => { act(() => root.unmount()); el.remove(); vi.resetAllMocks() })
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })

async function render(list: { workflows: unknown[]; waiting_new?: unknown[] }) {
  api.get.mockImplementation(async (url: string) => (url.endsWith('/w1') ? flow() : url.endsWith('/choices') ? { departments: [], sections: [], fields: [] } : { waiting_new: [], ...list }))
  const router = createMemoryRouter([{ path: '/', element: <Workflows /> }, { path: '*', element: <p>Elsewhere</p> }])
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await act(async () => { root.render(<QueryClientProvider client={qc}><RouterProvider router={router} /></QueryClientProvider>) })
  await settle()
  return router
}
// The last one: a dialog's own button comes after the page behind it.
const button = (name: string) => [...document.querySelectorAll('button')].findLast((b) => b.getAttribute('aria-label') === name || b.textContent === name)
async function click(name: string) {
  const b = button(name)
  if (!b) throw new Error(`no button "${name}"`)
  await act(async () => { b.click() }); await settle()
}
async function type(label: string, v: string) {
  const i = document.querySelector<HTMLInputElement | HTMLSelectElement>(`[aria-label="${label}"]`)!
  const proto = i instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(i, v)
    i.dispatchEvent(new Event(i instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
  })
}
async function openCard() {
  await act(async () => { document.querySelector<HTMLButtonElement>('[aria-expanded]')!.click() }); await settle()
}

describe('Workflows', () => {
  it('sends every edit of a draft once, whole, with the version it was read at', async () => {
    api.put.mockResolvedValue({ pending: true })
    await render({ workflows: [row()] }); await openCard()
    await click('Edit workflow')
    expect(button('Send for approval')!.disabled).toBe(true)

    await click('Move Payout up')
    await click('Edit Papers'); await type('Time allowed', '5'); await click('Done')
    await click('Remove Payslips')
    await click('Add a document for Papers'); await type('Document', ' Visit report '); await click('Add document')
    await click('Add stage'); await type('Stage name', 'Archive'); await click('Add stage')
    expect(api.put).not.toHaveBeenCalled()

    await click('Send for approval')
    expect(api.put).toHaveBeenCalledTimes(1)
    const [url, body] = api.put.mock.calls[0]!
    expect(url).toBe('/pipelines/templates/w1')
    expect(body.version).toBe('v'.repeat(32))
    expect(body.stages.map((s: { id: string | null; label: string }) => [s.id, s.label])).toEqual([['s1', 'Papers'], ['s3', 'Payout'], ['s2', 'Credit'], [null, 'Archive']])
    expect(body.stages[0]).toMatchObject({ sla_hours: 120, documents: [{ id: null, name: 'Visit report' }] })
    // Only what can be edited goes back: the server refuses anything else.
    expect(Object.keys(body).sort()).toEqual(['description', 'documents', 'is_active', 'name', 'stages', 'version'])
    expect(el.textContent).toContain('It takes effect once another administrator approves it')
  })

  it('warns when nothing decides credit any more', async () => {
    await render({ workflows: [row()] }); await openCard()
    await click('Edit workflow'); await click('Remove Credit')
    expect(el.textContent).toContain('without a credit decision')
  })

  it('keeps the draft and says why when the server refuses', async () => {
    api.put.mockRejectedValue(new Error('This workflow changed since you opened it.'))
    await render({ workflows: [row()] }); await openCard()
    await click('Edit workflow'); await click('Remove Payout'); await click('Send for approval')
    expect(el.textContent).toContain('This workflow changed since you opened it.')
    expect(button('Discard')).toBeTruthy()
  })

  it('asks before leaving with unsent changes', async () => {
    const router = await render({ workflows: [row()] }); await openCard()
    await click('Edit workflow'); await click('Remove Payout')
    await act(async () => { await router.navigate('/deals') })
    expect(document.body.textContent).toContain('Leave without sending?')
    await click('Leave')
    expect(el.textContent).toContain('Elsewhere')
  })

  it('shows who is waiting, and offers no edit until it is decided', async () => {
    await render({ workflows: [row({ waiting_id: 'a1', asked_by: 'Asha', asked_by_me: false })],
      waiting_new: [{ waiting_id: 'a2', name: 'Deposits', asked_by: 'Ravi', asked_by_me: true }] })
    await openCard()
    expect(el.textContent).toContain('asked for by Asha')
    expect(el.textContent).toContain('A new workflow, "Deposits", is waiting for a second administrator. You asked for it')
    expect(button('Edit workflow')).toBeUndefined()
  })

  it('is read-only for everybody but administrators', async () => {
    who.role = 'member'
    await render({ workflows: [row()] }); await openCard()
    expect(el.textContent).toContain('Payslips')
    expect(button('Edit workflow')).toBeUndefined()
    expect(button('New workflow')).toBeUndefined()
  })

  it('creates one for a product that has none', async () => {
    api.post.mockResolvedValue({ pending: false })
    await render({ workflows: [row(), row({ id: 'w2', name: 'All', product_code: null })] })
    await click('New workflow'); await click('Continue')
    expect(button('Send for approval')!.disabled).toBe(true)
    await click('Add stage'); await type('Stage name', 'Checks'); await click('Add stage')
    await click('Send for approval')
    expect(api.post.mock.calls[0]).toMatchObject(['/pipelines/templates', { product_code: 'deposit', name: 'Deposit', stages: [{ label: 'Checks' }] }])
    expect(el.textContent).toContain('Saved. New deals follow it')
  })
})
