/** Which department gets a new request: read in words, tried on recent requests, sent for approval. */
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn() }))
vi.mock('@/shared/lib/portalApi', () => ({ portalApi: api, PortalApiError: class extends Error {} }))
import { NewRequests } from './NewRequests'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const departments = [{ key: 'retail', name: 'Retail' }, { key: 'private', name: 'Private banking' }]
const fields = [{ field: 'gross_monthly_income', kind: 'num', unit: 'money', label: 'Monthly income' }, { field: 'joint', kind: 'bool', label: 'Two people ask together' }]
const rule = { department: 'private', when: [{ field: 'gross_monthly_income', op: 'gte', value: 150000 }] }
const policy = { requests: { rules: [rule], default: 'retail', hours: true }, holders: true, admins: false }
let answers: Record<string, unknown>

const wait = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })
async function show() {
  const host = document.createElement('div'); document.body.appendChild(host)
  await act(async () => { createRoot(host).render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><NewRequests /></MemoryRouter></QueryClientProvider>) })
  for (let i = 0; i < 4; i++) await wait()
}
const button = (t: string) => [...document.querySelectorAll('button')].findLast((b) => b.textContent === t || b.getAttribute('aria-label') === t)
const click = async (t: string) => { await act(async () => { button(t)!.click() }); await wait(); await wait() }
const tick = async (t: string) => { await act(async () => { [...document.querySelectorAll('label')].find((l) => l.textContent?.startsWith(t))!.querySelector('input')!.click() }) }
async function set(label: string, v: string) {
  const el = [...document.querySelectorAll(`[aria-label="${label}"]`)].at(-1) as HTMLSelectElement | HTMLInputElement
  await act(async () => { Object.getOwnPropertyDescriptor(el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype, 'value')!.set!.call(el, v); el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true })) })
}
const page = () => document.body.textContent ?? ''
beforeEach(() => {
  document.body.innerHTML = ''; Object.values(api).forEach((m) => m.mockReset())
  answers = {
    '/members/my-access': { member_id: 'm', is_admin: true, member_role: 'maker', modules: [], products: null, departments: [] },
    '/pipelines/templates/choices': { departments: departments.map((d) => ({ ...d, offers: true, deals: true })), gives_steps: true, fields: [] },
    '/institution/work-calendar': { calendar: { days: [1, 2, 3, 4, 5], from: '08:30', to: '16:30', public: true, changes: {}, closed: {} }, holidays: [], timezone: '', country: null, pending: null },
    '/institution/work': { policy, live: { version_no: 1, live_from: '2027-01-02T00:00:00Z', approved_by: 'Dev' }, pending: null, departments, fields, used_by: [{ kind: 'approval', name: '#10 Large loans', live: true, departments: ['private'] }] },
  }
  api.get.mockImplementation(async (p: string) => { if (p in answers) return answers[p]; throw new Error(`no answer for ${p}`) })
})

describe('new requests', () => {
  it('says where each goes, and who may pass work on', async () => {
    await show()
    expect(page()).toContain('1. Private bankingMonthly income: at least MUR 150,000'); expect(page()).toContain('RetailEverything else')
    expect(page()).toContain('counts in your working hours'); expect(page()).toContain('Whoever has a request or a stage can pass it to a colleague')
    expect(page()).toContain('Administrators see only what their own departments get.'); expect(page()).toContain('#10 Large loans (credit approval)')
  })
  it('a change is tried on recent requests before it is sent', async () => {
    api.post.mockResolvedValue({ days: 90, requests_checked: 3, rules: [1, 2], departments: [{ key: 'retail', name: 'Retail', count: 2 }, { key: 'private', name: 'Private banking', count: 1 }],
      sample: [{ request_id: 'r1', product_label: 'Home Loan', amount: 2_000_000, currency: 'MUR', was: null, department: 'Retail', rule: 2, met: [{ field: 'joint', op: 'eq', value: true, actual: true }] }] })
    api.put.mockResolvedValue({ pending: true })
    await show(); await click('Change'); await click('Add a rule')
    await click('Try it on recent requests'); expect(page()).toContain('Rule 2: choose a department.'); expect(api.post).not.toHaveBeenCalled()
    await set('Department of rule 2', 'retail'); await set('Condition', 'joint')
    await click('Move rule 2 up'); await click('Try it on recent requests')
    const requests = { rules: [{ department: 'retail', when: [{ field: 'joint', op: 'eq', value: true }] }, rule], default: 'retail', hours: true }
    expect(api.post).toHaveBeenCalledWith('/institution/work/preview', { requests })
    expect(page()).toContain('Of 3 requests in the last 90 days: Retail 2, Private banking 1.'); expect(page()).toContain('Fits 2 requests of the last 90 days')
    await tick('Whoever has a request'); await set('Why', 'Couples stay in Retail'); await click('Send for approval')
    expect(api.put).toHaveBeenCalledWith('/institution/work', { policy: { requests, holders: false, admins: false }, reason: 'Couples stay in Retail' })
    expect(page()).toContain('when a second person approves it')
  })
  it('a bank can go back to one shared list', async () => {
    api.put.mockResolvedValue({ pending: false })
    await show(); await click('Change'); await tick('One shared list'); await click('Send for approval')
    expect(api.put).toHaveBeenCalledWith('/institution/work', { policy: { ...policy, requests: null }, reason: null }); expect(page()).toContain('New requests follow it from now on')
  })
  it('without the add-on, says how to get it; to others it is not shown', async () => {
    answers['/pipelines/templates/choices'] = { departments: departments.map((d) => ({ ...d, offers: true, deals: true })), gives_steps: false, fields: [] }
    await show(); expect(page()).toContain('ask Ficium for Work sharing'); expect(api.get).not.toHaveBeenCalledWith('/institution/work')
    document.body.innerHTML = ''; answers['/members/my-access'] = { ...(answers['/members/my-access'] as object), is_admin: false }
    await show(); expect(page()).toBe('')
  })
})
