/** People and departments: one list, changes that go together, one person, handing work over, and my team. */
import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn() }))
vi.mock('@/shared/lib/portalApi', () => ({ portalApi: api, PortalApiError: class extends Error {} }))
import { INSTITUTION_MODULE_LIST } from '@/shared/lib/modules'
import { ImAway } from './components/ImAway'
import { RequestDepartment } from './components/RequestDepartment'
import { departmentColumns, departmentFilters } from './components/listParts'
import { loginText } from './components/PersonSheet'
import {
  EMPTY, NO_DRAFTS, PAGES, asChange, asSent, happened, keep, keyFor, opensWords, overtaken, readyRules, withDrafts,
  type Department, type Listed, type Person, type RequestDepartment as Where, type SetUp,
} from './departments'
import MyTeam from './pages/MyTeam'
import PeopleAndDepartments from './pages/PeopleAndDepartments'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const dept = (key: string, name: string, over: Partial<Listed> = {}): Listed => ({ ...EMPTY, key, name, requests: 0, steps: 0, used_by: [], ...over })
const sells = ['inst:marketplace', 'inst:bids']
const retail = dept('retail', 'Retail', { opens: sells, people: [{ id: 'p1', role: 'works' }, { id: 'p2', role: 'checks' }], requests: 2 })
const risk = dept('risk', 'Credit risk', { opens: ['inst:pipeline', 'inst:approvals'], people: [{ id: 'p2', role: 'head' }] })
const setUp = (over: Partial<SetUp> = {}): SetUp => ({ departments: [retail, risk], products: [{ id: 'x1', label: 'Home Loan' }], shares_work: true, sends_requests: false, problems: [], gone: ['legal'], pending: null, ...over })
const person = (id: string, name: string, over: Partial<Person> = {}): Person =>
  ({ id, auth_user_id: `u${id}`, full_name: name, email: `${name.toLowerCase()}@bank.mu`, active: true, is_admin: false, is_primary_admin: false, away: false, created_at: '2026-12-01T00:00:00Z', departments: [], ...over })
const people = [person('p1', 'Sam', { departments: [{ key: 'retail', name: 'Retail', role: 'works' }] }), person('p2', 'Cara', { departments: [{ key: 'retail', name: 'Retail', role: 'checks' }, { key: 'risk', name: 'Credit risk', role: 'head' }] }),
  person('p3', 'Zoe'), person('p4', 'Anna', { is_admin: true })]
let answers: Record<string, unknown>
const access = (over = {}) => ({ member_id: 'p4', is_admin: true, member_role: 'maker', modules: ['inst:team'], products: null, departments: [], ...over })

const wait = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })
async function show(ui: ReactNode, at = '/setup?section=team') {
  const host = document.createElement('div'); document.body.appendChild(host)
  await act(async () => { createRoot(host).render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[at]}>{ui}</MemoryRouter></QueryClientProvider>) })
  for (let i = 0; i < 4; i++) await wait()
}
const button = (t: string) => [...document.querySelectorAll('button')].findLast((b) => b.textContent === t || b.getAttribute('aria-label') === t)
const click = async (t: string) => { const b = button(t); if (!b) throw new Error(`no button ${t}`); await act(async () => { b.click() }); await wait(); await wait(); await wait() }
async function set(label: string, v: string) {
  const el = [...document.querySelectorAll(`[aria-label="${label}"]`)].at(-1) as HTMLSelectElement | HTMLInputElement
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  await act(async () => { Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, v); el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true })) })
  await wait(); await wait()
}
/** The Change button of one department's card. */
const change = async (name: string) => { const card = [...document.querySelectorAll('li')].find((l) => l.querySelector('h3')?.textContent?.startsWith(name))!; await act(async () => { [...card.querySelectorAll('button')].find((b) => b.textContent === 'Change')!.click() }); await wait() }
const page = () => document.body.textContent ?? ''
beforeEach(() => {
  document.body.innerHTML = ''; Object.values(api).forEach((m) => m.mockReset())
  answers = { '/members/my-access': access(), '/institution/departments': setUp(), '/members?include_inactive=true': people, '/members/pending': [], '/institutions/me': { modules: ['marketplace', 'pipeline'] } }
  api.get.mockImplementation(async (p: string) => { if (p in answers) return answers[p]; throw new Error(`no answer for ${p}`) })
})

describe('the words and the drafts', () => {
  it('every page can be given to a department once, except approving offers, which comes with checking', () => {
    const keys = PAGES.flatMap(([, k]) => k)
    expect([...keys, 'inst:bid_approval'].sort()).toEqual(INSTITUTION_MODULE_LIST.map((m) => m.key).sort())
    expect(opensWords([retail, risk], [{ key: 'retail', role: 'works' }])).toBe('Requests and messages, Bids')
    expect(opensWords([retail, risk], [{ key: 'retail', role: 'checks' }])).toBe('Requests and messages, Bids, Approve offers')
    expect(opensWords([retail, risk], [{ key: 'risk', role: 'head' }])).toBe('Deals, Credit decisions')
  })
  it('a department gets a key people can read, and never one that was used', () => {
    expect([keyFor('Crédit & Risque', []), keyFor('Legal', ['legal', 'legal_2']), keyFor('私人銀行', [])]).toEqual(['credit_risque', 'legal_3', 'department'])
  })
  it('only what differs is a change, and changes stay in their order', () => {
    const same = keep(NO_DRAFTS, { ...asSent(retail), people: [...retail.people].reverse() }, retail)
    expect(same).toEqual(NO_DRAFTS)
    let d = keep(NO_DRAFTS, { ...asSent(retail), name: 'Retail bank' }, retail); d = keep(d, { ...asSent(risk), name: 'Risk' }, risk); d = keep(d, { ...asSent(retail), name: 'Retail banking' }, retail)
    expect(asChange(d).save.map((x) => x.name)).toEqual(['Retail banking', 'Risk'])
    expect(Object.keys(asChange(d).save[0]!)).not.toContain('requests')
    expect(asChange({ ...d, remove: { risk: 'retail' } })).toMatchObject({ save: [{ key: 'retail' }], remove: [{ key: 'risk', to: 'retail' }] })
    expect(withDrafts([retail, risk], { ...d, remove: { risk: null } }).map((x) => [x.name, x.draft])).toEqual([['Retail banking', 'changed'], ['Risk', 'removed']])
    expect(overtaken([retail, risk], d)).toEqual([])
    expect(overtaken([{ ...retail, about: 'Changed by a colleague' }, risk], d)).toEqual(['Retail'])
  })
  it('rules say what is missing', () => {
    const fields = [{ field: 'amount', kind: 'num' as const, label: 'Amount' }]
    const call = (i: number) => `Rule ${i + 1}`
    expect(readyRules([{ id: 1, department: '', when: [] }], fields, call)).toBe('Rule 1: choose a department.')
    expect(readyRules([{ id: 1, department: 'retail', when: [] }], fields, call)).toBe('Rule 1: add a condition, or remove it.')
  })
  it('sign-in, in a line', () => expect([loginText({ available: false }), loginText({ available: true, password_set: false }), loginText({ available: true, password_set: true }), loginText({ available: true, password_set: true, authenticator_set: true })])
    .toEqual(['Sign-in details unavailable right now', 'Invited, no password set yet', 'Password set, no authenticator yet', 'Password and authenticator set']))
})

describe('departments', () => {
  it('shows who is in each, what they open, and who has none', async () => {
    await show(<PeopleAndDepartments />)
    expect(page()).toContain('Cara (checker), Sam'); expect(page()).toContain('Requests and messages, Bids'); expect(page()).toContain('2 requests')
    expect(page()).toContain('1 person is in no department, so they open nothing.')
    await click('See who'); expect(page()).toContain('Zoe'); expect(page()).toContain('None yet')
  })
  it('collects changes, says what they mean for each person, and sends them as one request', async () => {
    const sent: Department[][] = []
    api.post.mockResolvedValue({ problem: null, effect: [{ name: 'Zoe', said: 'Will also open Deals' }] }); api.put.mockImplementation(async (_: string, b: { save: Department[] }) => { sent.push(b.save); return { pending: true } })
    await show(<PeopleAndDepartments />)
    await change('Credit risk'); await set('Add a person', 'p3'); await set('What Zoe does', 'looks'); await click('Done')
    await click('Add a department'); await click('Legal'); await click('Add')
    expect(page()).toContain('2 changes not sent yet'); expect(page()).not.toContain('in no department'); expect(api.put).not.toHaveBeenCalled()
    await click('Review and send')
    expect(api.post).toHaveBeenCalledWith('/institution/departments/check', expect.objectContaining({ remove: [] }))
    expect(page()).toContain('Legal: new'); expect(page()).toContain('ZoeWill also open Deals')
    await set('Why', 'New lawyer'); await click('Send for approval')
    expect(api.put).toHaveBeenCalledTimes(1); expect(api.put.mock.calls[0]![1]).toMatchObject({ reason: 'New lawyer', remove: [] })
    expect(sent[0]!.map((d) => d.key)).toEqual(['risk', 'legal_2'])     // legal was used before, by one that is gone
    expect(sent[0]![0]!.people).toEqual([{ id: 'p2', role: 'head' }, { id: 'p3', role: 'looks' }])
    expect(page()).toContain('when a second person approves it'); expect(page()).not.toContain('not sent yet')
  })
  it('what nobody could do is said before anything is sent', async () => {
    api.post.mockResolvedValue({ problem: 'Retail gets new requests, and nobody in it can approve an offer. Add a checker or a head.', effect: [] })
    await show(<PeopleAndDepartments />)
    await change('Retail'); await click('Remove Cara'); await click('Done'); await click('Review and send')
    expect(page()).toContain('nobody in it can approve an offer'); expect(button('Send for approval')!.disabled).toBe(true)
  })
  it('needs a name of its own, and a fair time limit', async () => {
    await show(<PeopleAndDepartments />)
    await click('Add a department'); await click('One of your own'); await click('Done')
    expect(page()).toContain('Give the department a name.')
    await set('Name', ' credit RISK '); await click('Done'); expect(page()).toContain('There is already a department called credit RISK.')
    await click('Cancel'); await change('Retail')
    const tick = [...document.querySelectorAll('label')].find((l) => l.textContent?.startsWith('Tell the head when'))!.querySelector('input')!
    await act(async () => { tick.click() }); await set('Hours until a request is late', '999'); await click('Done')
    expect(page()).toContain('from 1 to 240')
  })
  it('one with open work can only go when another takes it', async () => {
    await show(<PeopleAndDepartments />)
    await change('Retail'); await click('Remove this department')
    expect(button('Remove')!.disabled).toBe(true); await set('Department that takes its open work', 'risk'); await click('Remove')
    expect(page()).toContain('To be removed, not sent'); await click('Keep it'); expect(page()).not.toContain('not sent')
  })
  it('while a change waits, nobody starts another; and only administrators change anything', async () => {
    answers['/institution/departments'] = setUp({ pending: { action_id: 'a', reason: 'New branch', maker_name: 'Dev', created_at: '2027-01-02T00:00:00Z' } })
    await show(<PeopleAndDepartments />)
    expect(page()).toContain('Dev asked on'); expect(page()).toContain('New branch'); expect(button('Change')).toBeUndefined(); expect(button('Add a department')).toBeUndefined()
    document.body.innerHTML = ''; answers['/institution/departments'] = setUp(); answers['/members/my-access'] = access({ is_admin: false, member_id: 'p2' })
    await show(<PeopleAndDepartments />)
    expect(page()).toContain('Credit risk'); expect(button('Change')).toBeUndefined()
  })
  it('without the add-on, says what Work sharing adds and offers none of it', async () => {
    answers['/institution/departments'] = setUp({ shares_work: false })
    await show(<PeopleAndDepartments />)
    await change('Retail')
    expect(page()).toContain('ask Ficium for Work sharing'); expect(page()).not.toContain('How its work is shared out')
  })
})

const at = '/setup?section=team&tab=people'
const openPerson = async (name: string) => { await click([...document.querySelectorAll('th button')].find((b) => b.textContent?.startsWith(name))!.textContent!) }
describe('people', () => {
  it('one form and one approval add a person', async () => {
    api.post.mockResolvedValue({ pending: true })
    await show(<PeopleAndDepartments />, at)
    await click('Add a person'); await set('First name', 'Nadia'); await set('Work email', 'nadia@bank.mu')
    expect(button('Send for approval')!.disabled).toBe(true)     // no department yet
    await set('Add a department', 'retail'); await set('What Retail does', 'checks')
    expect(page()).toContain('Opens: Requests and messages, Bids, Approve offers.')
    await click('Send for approval')
    expect(api.post).toHaveBeenCalledWith('/members', { first_name: 'Nadia', last_name: '', email: 'nadia@bank.mu', departments: [{ key: 'retail', role: 'checks' }] })
    expect(page()).toContain('Nadia gets an email to set a password')
  })
  it('a change to one person sends every department they stay in', async () => {
    answers['/members/p2'] = { login: { available: true, password_set: true, authenticator_set: true } }; answers['/members/p2/cases'] = { requests: 0, deals: 0, tasks: 0, can_hand_over: true, colleagues: [] }
    api.put.mockResolvedValue({ pending: true })
    await show(<PeopleAndDepartments />, at); await openPerson('Cara')
    expect(page()).toContain('Nothing now'); expect(button('Send for approval')).toBeUndefined()
    await click('Remove Retail'); await set('Why', 'Moves to risk'); await click('Send for approval')
    expect(api.put).toHaveBeenCalledWith('/members/p2/departments', { departments: [{ key: 'risk', role: 'head' }], reason: 'Moves to risk' })
  })
  it('everything one person has goes to one colleague, after saying what stays', async () => {
    answers['/members/p1'] = {}; answers['/members/p1/cases'] = { requests: 3, deals: 1, tasks: 1, can_hand_over: true, colleagues: [{ id: 'p2', name: 'Cara', away: false, departments: 'Retail' }, { id: 'p9', name: 'Leo', away: true, departments: 'Retail' }] }
    api.post.mockImplementation(async () => ({ cases: 3, tasks: 1, left: [{ why: 'Cara doesn’t work in Legal.', count: 1 }] }))
    await show(<PeopleAndDepartments />, at); await openPerson('Sam')
    expect(page()).toContain('3 requests, 1 deal and 1 task'); await click('Hand over')
    expect([...document.querySelectorAll<HTMLOptionElement>('[aria-label="Who takes over"] option')].map((o) => [o.textContent, o.disabled])).toEqual([['Choose', true], ['Cara, Retail', false], ['Leo, Retail, away', true], ['Their departments share it out', false]])
    await set('Who takes over', 'p2')
    expect(api.post).toHaveBeenLastCalledWith('/members/p1/hand-over', { to: 'p2', only_check: true })
    expect(page()).toContain('3 cases and 1 task will move.'); expect(page()).toContain('1: Cara doesn’t work in Legal.')
    await set('Why', 'On leave'); await click('Hand over')
    expect(api.post).toHaveBeenLastCalledWith('/members/p1/hand-over', { to: 'p2', reason: 'On leave' }); expect(page()).toContain('3 cases and 1 task handed over.')
  })
  it('switching somebody off says what happens to their work, and is asked for', async () => {
    answers['/members/p1'] = {}; answers['/members/p1/cases'] = { requests: 1, deals: 0, tasks: 0, can_hand_over: true, colleagues: [] }; api.post.mockResolvedValue({ action_id: 'a', status: 'pending' })
    await show(<PeopleAndDepartments />, at); await openPerson('Sam'); await click('Switch off access')
    expect(page()).toContain('What is open with them goes back to their departments.'); await click('Send for approval')
    expect(api.post).toHaveBeenCalledWith('/members/p1/deactivate', {})
  })
  it('the first administrator is not changed here', async () => {
    answers['/members?include_inactive=true'] = [person('p4', 'Anna', { is_admin: true, is_primary_admin: true })]; answers['/members/p4'] = {}; answers['/members/p4/cases'] = { requests: 0, deals: 0, tasks: 0, can_hand_over: true, colleagues: [] }
    await show(<PeopleAndDepartments />, at); await openPerson('Anna')
    expect(page()).toContain('First administrator'); expect(button('Switch off access')).toBeUndefined()
  })
})

const staff = (id: string, name: string, over = {}) => ({ id, name, role: 'works', away: false, until: null, requests: 0, steps: 0, late: 0, ...over })
describe('my team', () => {
  const mine = { shared: true, holders: true, me: { away: false, until: null }, departments: [
    { key: 'retail', name: 'Retail', role: 'checks', leads: true, give: 'turn', offers: true, deals: true, people: [staff('p1', 'Sam', { requests: 2, steps: 1, late: 1 }), staff('p2', 'Cara', { role: 'checks' })] },
    { key: 'legal', name: 'Legal', role: 'works', leads: false, give: 'open', offers: false, deals: true, people: [] }] }
  it('who leads sees who has what and how each does; only the departments they lead', async () => {
    const n = { received: 4, offered: 2, declined: 0, won: 1, late: 1, waiting: 1, hours_to_offer: '3.5' }
    Object.assign(answers, { '/members/my-access': access({ is_admin: false, member_id: 'p2' }), '/institution/departments/mine': mine, '/institution/departments/results?days=30': { days: 30, departments: [{ key: 'retail', name: 'Retail', requests: { ...n, people: [{ name: null, ...n }] }, steps: null }] }, '/institution/work-calendar': { calendar: null } })
    api.put.mockResolvedValue({ passed_on: 1 })
    await show(<MyTeam />)
    expect(page()).toContain('2 requests, 1 deal step, 1 late'); expect(page()).toContain('3.5 h'); expect(page()).not.toContain('Legal'); expect(page()).not.toContain('Steps of deals')
    await click('Is away')
    expect(api.put).toHaveBeenCalledWith('/institution/departments/away', { member_id: 'p1', away: true, pass_on: true })
  })
  it('I say I’m away, and choose who takes what I have', async () => {
    Object.assign(answers, { '/members/my-access': access({ is_admin: false, member_id: 'p1' }), '/institution/departments/mine': mine, '/members/p1/cases': { requests: 2, deals: 0, tasks: 0, can_hand_over: true, colleagues: [{ id: 'p2', name: 'Cara', away: false, departments: 'Retail' }] } })
    api.post.mockResolvedValue({ cases: 2, tasks: 0, left: [] }); api.put.mockResolvedValue({ passed_on: 0 })
    await show(<ImAway part="button" />)
    await click('I’m away'); expect(page()).toContain('Who takes what you have open: 2 requests')
    await set('Who takes what you have open', 'p2'); await set('Last day away', '2027-01-15'); await click('I’m away')
    expect(api.post).toHaveBeenCalledWith('/members/p1/hand-over', { to: 'p2' })
    expect(api.put).toHaveBeenCalledWith('/institution/departments/away', { away: true, until: '2027-01-15', pass_on: true })
  })
  it('a bank that lets only heads pass work on offers me no colleague', async () => {
    Object.assign(answers, { '/members/my-access': access({ is_admin: false, member_id: 'p1' }), '/institution/departments/mine': mine, '/members/p1/cases': { requests: 2, deals: 0, tasks: 0, can_hand_over: false, colleagues: [{ id: 'p2', name: 'Cara', away: false, departments: 'Retail' }] } })
    await show(<ImAway part="button" />); await click('I’m away')
    expect([...document.querySelectorAll('[aria-label="Who takes what you have open"] option')].map((o) => o.textContent)).toEqual(['My departments share it out', 'Nobody, it stays with me'])
  })
})

const where: Where = { key: 'private', name: 'Private banking', owner_id: 'p1', owner: 'Sam', mine: false, due_at: null, late: true, auto: true, rule: 1, met: [], can_take: false, can_give: true, can_move: true, can_put_back: false, can_offer: false, can_check: false }
describe('a request', () => {
  const detail = (d: Partial<Where>) => ({ department: { ...where, ...d }, departments: [{ key: 'retail', name: 'Retail' }], history: [], people: [
    { id: 'p2', name: 'Anna', role: 'works', away: false, until: null, waiting: 2, can: true }, { id: 'p3', name: 'Ravi', role: 'works', away: true, until: null, waiting: 0, can: false }] })
  it('is given to someone who can price it, not to someone away', async () => {
    answers['/institution/departments/requests/r1'] = detail({}); api.post.mockResolvedValue({})
    await show(<RequestDepartment requestId="r1" />)
    expect(page()).toContain('Sam has it'); expect(page()).not.toContain('Take it')
    await click('Give to someone')
    expect([...document.querySelectorAll('option')].map((o) => [o.textContent, o.disabled]).slice(1)).toEqual([['Anna, 2 waiting', false], ['Ravi, 0 waiting, away', true]])
    await set('Person', 'p2'); await click('Give')
    expect(api.post).toHaveBeenCalledWith('/institution/departments/requests/r1', { what: 'give', member_id: 'p2', reason: undefined })
  })
  it('is passed on by who has it, and moves only with a reason', async () => {
    answers['/institution/departments/requests/r1'] = detail({ mine: true }); api.post.mockResolvedValue({})
    const gone = vi.fn()
    await show(<RequestDepartment requestId="r1" onGone={gone} />)
    expect(button('Pass it to a colleague')).toBeDefined(); await click('Move to another department'); await set('Department', 'retail')
    expect(button('Move')!.disabled).toBe(true); await set('Why', 'A first home'); await click('Move')
    expect(api.post).toHaveBeenCalledWith('/institution/departments/requests/r1', { what: 'move', department: 'retail', reason: 'A first home' }); expect(gone).toHaveBeenCalled()
  })
  it('tells its story in words', () => {
    const h = { department: 'Retail', owner: 'Sam', by: 'Anna', reason: 'Speaks Hindi', at: '' }
    expect([happened({ ...h, what: 'given' }), happened({ ...h, what: 'offered', by: null, reason: null }), happened({ ...h, what: 'handed_over' }), happened({ ...h, what: 'moved', reason: null })]).toEqual(
      ['Given to Sam, by Anna: Speaks Hindi', 'An automatic offer was made', 'Handed over to Sam, by Anna: Speaks Hindi', 'Moved to Retail, by Anna'])
  })
  it('a bank with one shared list sees no column and no filter', () => {
    expect(departmentColumns([{ department: null }])).toEqual([]); expect(departmentFilters([{}])).toEqual([])
    const late = departmentFilters([{ department: where }]).find((f) => f.key === 'whose')!
    expect([late.test({ department: where }, 'late'), late.test({ department: where }, 'mine')]).toEqual([true, false])
  })
})
