import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const get = vi.fn(); const post = vi.fn(); const put = vi.fn()
vi.mock('@/shared/lib/portalApi', () => ({ portalApi: { get: (p: string) => get(p), post: (p: string, b: unknown) => post(p, b), put: (p: string, b: unknown) => put(p, b) }, PortalApiError: class extends Error {} }))
import { RequestSection } from './components/RequestSection'
import { sectionColumns, sectionFilters } from './components/listParts'
import Sections from './pages/Sections'
import { newSection, removeSection, stepWords, toDraft, toPolicy, type Policy, type RequestSection as Where, type Section } from './lib/sections'
import type { Field } from '../client-tiers/lib/tiers'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const section = (key: string, name: string, over: Partial<Section> = {}): Section =>
  ({ key, name, people: ['p1'], heads: [], give: 'turn', see: 'section', offer: 'anyone', auto: true, tell: 'owner', late: null, ...over })
const policy: Policy = {
  sections: [section('retail', 'Retail'), section('private', 'Private banking', { heads: ['p2'], late: { hours: 8, then: { hours: 4, to: 'retail' } } })],
  rules: [{ section: 'private', when: [{ field: 'gross_monthly_income', op: 'gte', value: 150000 }, { field: 'tier', op: 'in', value: ['A'] }] }],
  default: 'retail', others: 'none', admins: false, pass_on: 'heads', deals: 'section', hours: { days: [1, 2], from: '08:30', to: '16:30', closed: ['2027-01-01'] },
}
const fields: Field[] = [{ field: 'gross_monthly_income', kind: 'num', unit: 'money', label: 'Monthly income' }, { field: 'tier', kind: 'str', label: 'Client tier', options: ['A', 'B'] }]
const people = [{ id: 'p1', name: 'Sam', email: '', team: null, is_admin: false, prices: true }, { id: 'p2', name: 'Anna', email: '', team: null, is_admin: false, prices: true }]
const setUp = { live: { version_no: 1, policy, live_from: '2027-01-02T00:00:00Z', approved_by: 'Asha' }, ever_set: true, pending: null, fields, people, starter: policy, used_by: [] }
const where: Where = { key: 'private', name: 'Private banking', owner_id: 'p1', owner: 'Sam', mine: false, due_at: null, late: true, auto: true, rule: 1, met: [], can_take: false, can_give: true, can_move: true, can_put_back: false, can_offer: false }

const wait = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })
async function show(ui: ReactNode) {
  const host = document.createElement('div'); document.body.appendChild(host)
  await act(async () => { createRoot(host).render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>) })
  await wait(); await wait()
  return host
}
const click = async (h: ParentNode, t: string) => { await act(async () => { [...h.querySelectorAll('button')].find((b) => b.textContent === t)!.click() }); await wait() }
async function set(h: ParentNode, label: string, v: string) {
  const el = h.querySelector(`[aria-label="${label}"]`) as HTMLSelectElement | HTMLInputElement
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  await act(async () => { Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, v); el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true })) })
}
beforeEach(() => { document.body.innerHTML = ''; [get, post, put].forEach((m) => m.mockReset()) })

describe('the form', () => {
  it('sends back exactly what it was given', () => expect(toPolicy(toDraft(policy), fields)).toEqual(policy))
  it('says what is missing', () => {
    const d = toDraft(policy)
    expect(toPolicy({ ...d, sections: [...d.sections, newSection(d)] }, fields)).toBe('Give every section a name.')
    expect(toPolicy({ ...d, sections: [{ ...d.sections[0]!, people: [] }] }, fields)).toBe('Retail: add at least one person.')
    expect(toPolicy({ ...d, rules: [{ ...d.rules[0]!, when: [] }] }, fields)).toBe('Rule 1: add a condition, or remove the rule.')
  })
  it('removing a section takes its rules, and nothing points at it any more', () => {
    const d = toDraft(policy)
    expect(removeSection(d, 'private').rules).toEqual([])
    const left = removeSection(d, 'retail')
    expect(left.default).toBe('private'); expect(left.sections[0]!.late!.move).toBe(false)
  })
})

describe('the page', () => {
  it('reads the set-up in words and sends a change for approval', async () => {
    get.mockResolvedValue(setUp); put.mockResolvedValue({ pending: true })
    const h = await show(<Sections />)
    expect(h.textContent).toContain('Monthly income: at least MUR 150,000')
    expect(h.textContent).toContain('Late after 8 hours: the head is told, and 4 hours later it moves to Retail.')
    await click(h, 'Change'); await set(h, 'People in no section see', 'all'); await click(h, 'Send for approval')
    expect(put).toHaveBeenCalledWith('/institution/sections', { policy: { ...policy, others: 'all' }, reason: null })
    expect(h.textContent).toContain('when a second person approves')
  })
})

describe('a request', () => {
  it('can be given to someone who can price it, not to someone away', async () => {
    get.mockResolvedValue({ section: where, sections: [{ key: 'retail', name: 'Retail' }], history: [], people: [
      { id: 'p2', name: 'Anna', away: false, until: null, waiting: 2, can: true, head: true }, { id: 'p3', name: 'Ravi', away: true, until: null, waiting: 0, can: false, head: false }] })
    post.mockResolvedValue({})
    const h = await show(<RequestSection requestId="r1" />)
    expect(h.textContent).toContain('Sam has it'); expect(h.textContent).not.toContain('Take it')
    await click(h, 'Give to someone')
    expect([...h.querySelectorAll('option')].map((o) => [o.textContent, o.disabled]).slice(1)).toEqual([['Anna, 2 waiting', false], ['Ravi, 0 waiting, away', true]])
    await set(h, 'Person', 'p2'); await click(h, 'Give')
    expect(post).toHaveBeenCalledWith('/institution/sections/requests/r1', { what: 'give', member_id: 'p2', reason: undefined })
  })
  it('tells its story in words', () => {
    const h = { section_name: 'Retail', owner: 'Sam', by: 'Anna', reason: 'Speaks Hindi', at: '' }
    expect(stepWords({ ...h, what: 'given' })).toBe('Given to Sam, by Anna: Speaks Hindi')
    expect(stepWords({ ...h, what: 'offered', by: null, reason: null })).toBe('An automatic offer was made')
  })
  it('a bank without sections sees no column and no filter', () => {
    expect(sectionColumns([{ section: null }])).toEqual([]); expect(sectionFilters([{}])).toEqual([])
    const late = sectionFilters([{ section: where }]).find((f) => f.key === 'whose')!
    expect([late.test({ section: where }, 'late'), late.test({ section: where }, 'mine')]).toEqual([true, false])
  })
})
