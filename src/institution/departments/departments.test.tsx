/** Departments on the bank's side: setting them up, the progress bar, who has a step, and sending a deal back. */
import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const get = vi.fn(); const post = vi.fn(); const put = vi.fn()
const who = vi.hoisted(() => ({ role: 'institution_admin', addOn: true }))
vi.mock('@/shared/lib/portalApi', () => ({ portalApi: { get: (p: string) => get(p), post: (p: string, b: unknown) => post(p, b), put: (p: string, b: unknown) => put(p, b) }, PortalApiError: class extends Error {} }))
vi.mock('@/shared/lib/ficiumAuth', () => ({ getTokenPayload: () => ({ user_role: who.role }) }))
import { DealProgress } from '@/institution/pipeline/components/DealProgress'
import { StageCard } from '@/institution/pipeline/components/StageCard'
import { deal, step } from '@/institution/pipeline/components/fixtures'
import { doneAgain, eventWords, timeLeft, together } from '@/institution/pipeline/lib/steps'
import { InstitutionPipelines } from '@/institution/pipeline/pages/InstitutionPipelines'
import type { StageInstance } from '@/institution/pipeline/types/pipeline'
import { DealTasks } from '@/institution/tasks/components/DealTasks'
import { ClientWait } from '@/institution/workflows/ClientWait'
import { StageModal } from '@/institution/workflows/StageModal'
vi.mock('@/shared/hooks/useModuleAccess', () => ({ useModuleAccess: () => ({ allowed: who.addOn, isLoading: false }) }))
import Departments from './Departments'
import { newDepartment, problem, type Department, type Policy } from './departments'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const dept = (key: string, name: string, over: Partial<Department> = {}): Department => ({ key, name, people: ['p1'], checkers: [], heads: ['p2'], give: 'turn', ...over })
const policy: Policy = { departments: [dept('sales', 'Sales'), dept('legal', 'Legal')], reassign: 'heads', see: 'theirs' }
const people = [{ id: 'p1', name: 'Rita', email: '', team: null, works: true }, { id: 'p2', name: 'Anna', email: '', team: null, works: false }]
const used = [{ key: 'legal', workflow: 'Home Loan', stage: 'Mortgage deed', two_people: true }]
const setUp = (over = {}) => ({ live: { version_no: 2, policy, live_from: '2027-01-02T00:00:00Z', approved_by: 'Asha' }, pending: null, people, starter: policy, used_by: used, ...over })

const wait = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })
async function show(ui: ReactNode) {
  const host = document.createElement('div'); document.body.appendChild(host)
  await act(async () => { createRoot(host).render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>) })
  await wait(); await wait()
  return host
}
const button = (t: string) => [...document.querySelectorAll('button')].findLast((b) => b.textContent === t || b.getAttribute('aria-label') === t)
const click = async (t: string) => { const b = button(t); if (!b) throw new Error(`no button ${t}`); await act(async () => { b.click() }); await wait(); await wait() }
async function set(label: string, v: string) {
  const el = document.querySelector(`[aria-label="${label}"]`) as HTMLSelectElement | HTMLInputElement | HTMLTextAreaElement
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  await act(async () => { Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, v); el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true })) })
  await wait()
}
const page = () => document.body.textContent ?? ''
beforeEach(() => { document.body.innerHTML = ''; who.role = 'institution_admin'; [get, post, put].forEach((m) => m.mockReset()); post.mockResolvedValue({}) })

describe('setting departments up', () => {
  it('reads them in words, with what each does, and sends a change for approval', async () => {
    get.mockResolvedValue(setUp()); put.mockResolvedValue({ pending: true })
    await show(<Departments />)
    expect(page()).toContain('Mortgage deed (Home Loan)'); expect(page()).toContain('Sales: no step yet')
    expect(button('Work without departments')).toBeUndefined()   // a workflow uses one
    await click('Change')
    expect(page()).toContain('Anna (can’t work on deals)')
    await set('Who can give a step to someone else', 'checkers'); await set('Reason', 'Faster')
    await click('Send for approval')
    expect(put).toHaveBeenCalledWith('/institution/departments', { policy: { ...policy, reassign: 'checkers' }, reason: 'Faster' })
    expect(page()).toContain('when a second person approves it')
  })
  it('is for administrators', async () => {
    who.role = 'maker'
    await show(<Departments />)
    expect(page()).toContain('Only an administrator'); expect(get).not.toHaveBeenCalled()
  })
  it('says what is missing', () => {
    const say = (d: Partial<Department>) => problem({ ...policy, departments: [dept('legal', 'Legal', d)] }, used)
    expect(say({})).toBeNull(); expect(say({ name: ' ' })).toBe('Give every department a name.'); expect(say({ heads: [] })).toContain('Legal: add a head')
    expect(say({ people: [], heads: ['p2'] })).toContain('“Mortgage deed” needs two')
    expect(newDepartment([dept('department_2', 'x')]).key).toBe('department_3')
  })
})

const legal = { department_key: 'legal', department: 'Legal' }
const STEPS = (): StageInstance[] => [
  step('File', { status: 'completed', completed_at: '2027-01-04T08:00:00Z', department: 'Sales' }),
  step('Credit', { status: 'completed', approval_route: true }),
  step('Letter', { status: 'active', department: 'Legal', sla_due_at: new Date(Date.now() + 73 * 3_600_000).toISOString(), work: { ...legal, owner: 'Rita', owner_id: 'p1' } }),
  step('Deed', { status: 'awaiting_approval', alongside: true, department: 'Legal', sla_due_at: new Date(Date.now() - 3 * 3_600_000).toISOString(), work: legal }),
  step('Large deals', { left_out: [{ field: 'amount', op: 'gte', value: 50_000_000, actual: 2_000_000 }] }),
  step('Pay out', { department: 'Operations' }),
]

describe('the progress bar', () => {
  it('is made of the bank’s own steps: who has each, how long is left, together when they run together', async () => {
    const h = await show(<DealProgress deal={deal(...STEPS())} />)
    expect(h.textContent).toContain('Step 3 of 5, 2 at the same time')
    const columns = [...h.querySelectorAll('ol')].at(-1)!.children
    expect([...columns].map((c) => c.textContent)).toEqual([expect.stringContaining('FileDone'), expect.stringContaining('CreditDone'),
      expect.stringMatching(/LetterLegalRita, 3 days left.*DeedA checker in Legal, 3 h late/), expect.stringContaining('Pay outOperations')])
    expect(h.textContent).not.toContain('Large deals')
  })
  it('on a phone shows the open steps first, and every step on request', async () => {
    const h = await show(<DealProgress deal={deal(...STEPS())} />)
    const phone = h.querySelector('ol')!
    expect(phone.children).toHaveLength(2)
    await click('Show every step')
    expect(phone.children).toHaveLength(5)
  })
  it('says when it is over, and shows nothing without steps', async () => {
    const h = await show(<><DealProgress deal={{ ...deal(step('One', { status: 'completed' })), status: 'completed' }} /><DealProgress deal={deal()} /></>)
    expect(h.textContent).toMatch(/^All 1 steps done/)
  })
  it('counts time in words', () => {
    const at = (min: number) => timeLeft(new Date(1e12 + min * 60_000).toISOString(), 1e12)!
    expect([at(30).text, at(90).text, at(60 * 72).text, at(-60 * 49).text]).toEqual(['30 min left', '1 h left', '3 days left', '2 days late'])
    expect([at(30).soon, at(60 * 30).soon, at(-1).late]).toEqual([true, false, true])
  })
})

describe('a step', () => {
  const card = (s: StageInstance, ...before: StageInstance[]) => show(<StageCard stage={s} deal={deal(...before, s)} isActive />)
  it('is done by the person who has it; others read who that is', async () => {
    const h = await card(step('Letter', { status: 'active', work: { ...legal, owner: 'Rita' } }))
    expect(h.textContent).toContain('Legal: Rita has it'); expect(button('Mark complete')).toBeUndefined(); expect(button('Take it')).toBeUndefined()
  })
  it('can be taken, or given by the head to someone who is here', async () => {
    get.mockResolvedValue([{ id: 'p1', name: 'Rita', has_it: false, away: false, can: true, waiting: 2 }, { id: 'p3', name: 'Ravi', has_it: false, away: true, can: true, waiting: 0 }])
    await card(step('Letter', { status: 'active', work: { ...legal, can_take: true, can_give: true, can_do: true } }))
    await click('Take it')
    expect(post).toHaveBeenCalledWith('/pipelines/d1/stages/Letter/owner', { what: 'take' })
    await click('Give to someone')
    expect([...document.querySelectorAll<HTMLOptionElement>('[aria-label="Person"] option')].map((o) => [o.textContent, o.disabled])).toEqual([['Choose a person', true], ['Rita, 2 waiting', false], ['Ravi, 0 waiting, away', true]])
    await set('Person', 'p1'); await click('Give')
    expect(post).toHaveBeenLastCalledWith('/pipelines/d1/stages/Letter/owner', { what: 'give', member_id: 'p1', reason: undefined })
  })
  it('is never checked by who worked on it', async () => {
    await card(step('Letter', { status: 'awaiting_approval', work: { ...legal, checker: true, worked: true } }))
    expect(button('Approve')).toBeUndefined(); expect(page()).toContain('someone else has to check it')
  })
  it('that the deal does not need says why', async () => {
    const h = await card(STEPS()[4]!)
    expect(h.textContent).toMatch(/Amount asked for is .*2,000,000, needs at least .*50,000,000/)
  })
})

describe('sending back', () => {
  it('says that credit decides again before anything is sent', async () => {
    const steps = STEPS(); steps[2] = step('Letter', { status: 'active', work: { ...legal, mine: true, can_do: true, can_send_back: true } })
    await show(<StageCard stage={steps[2]!} deal={deal(...steps)} isActive />)
    await click('Send back')
    expect([...document.querySelectorAll('[aria-label="To"] option')].map((o) => o.textContent)).toEqual(['Choose a step', 'Credit', 'File, Sales'])
    await set('To', 'File'); await set('Why', 'The amount changed')
    expect(page()).toContain('Done again after it: Credit. Credit has to decide again')
    await click('Send back')
    expect(post).toHaveBeenCalledWith('/pipelines/d1/stages/Letter/send-back', { to: 'File', reason: 'The amount changed', redo_all: false })
  })
  it('a checker sends it to who did it', async () => {
    await show(<StageCard stage={step('Letter', { status: 'awaiting_approval', work: { ...legal, owner: 'Rita', checker: true, can_send_back: true } })} deal={deal()} isActive />)
    await click('Send back'); await set('Why', 'Clause 4 is missing'); await click('Send back')
    expect(post).toHaveBeenCalledWith('/pipelines/d1/stages/Letter/send-back', { to: null, reason: 'Clause 4 is missing', redo_all: false })
  })
  it('keeps what is done unless it must be done again', () => {
    const three = ['One', 'Two', 'Three'].map((x) => step(x, { status: 'completed' }))
    const d = deal(...three, step('Four', { status: 'active' }))
    expect(doneAgain(d, three[0]!, false)).toEqual([]); expect(doneAgain(d, three[0]!, true).map((s) => s.label)).toEqual(['Two', 'Three'])
    expect(together([step('a'), step('b', { left_out: [] , alongside: true }), step('c', { alongside: true })]).map((g) => g.map((s) => s.label))).toEqual([['a', 'c']])
    const e = { stage_id: '', stage: '', owner: 'Ravi', by: 'Anna', reason: 'On leave', at: '' }
    expect([eventWords({ ...e, what: 'given' }), eventWords({ ...e, what: 'done', reason: null })]).toEqual(['Given to Ravi, by Anna: On leave', 'Finished by Anna'])
  })
})

describe('waiting for the client', () => {
  const client = { since: new Date(Date.now() - 3 * 86_400_000).toISOString(), papers: ['Payslips', 'Bank statement'], paused: true, reminders: 0 }
  const waits = (over = {}, work = {}) => step('File', { status: 'active', department: 'Sales', sla_due_at: new Date(Date.now() + 5 * 3_600_000).toISOString(), documents_required: 2, waiting: { client: { ...client, ...over } }, work: { department_key: 'sales', department: 'Sales', owner: 'Sam', can_do: true, ...work } })
  it('the bar says so, and who keeps the step', async () => {
    const h = await show(<DealProgress deal={deal(waits())} />)
    expect(h.textContent).toContain('Sales, SamWith the client, 3 days'); expect(h.textContent).not.toContain('h left')
  })
  it('one press reminds them, and not again the same day', async () => {
    await show(<StageCard stage={waits()} deal={deal()} isActive />)
    expect(page()).toContain('Payslips, Bank statement'); expect(page()).toContain('has stopped')
    await click('Remind the client')
    expect(post).toHaveBeenCalledWith('/pipelines/d1/stages/File/remind', {})
    document.body.innerHTML = ''
    await show(<StageCard stage={waits({ reminded_at: new Date().toISOString(), paused: false })} deal={deal()} isActive />)
    expect(button('Reminded')!.disabled).toBe(true); expect(page()).toContain('Your time for this step goes on.'); expect(page()).toContain('Last reminded today')
  })
  it('only who has the step, or the head, can remind them', async () => {
    await show(<StageCard stage={waits({}, { can_do: false })} deal={deal()} isActive />)
    expect(button('Remind the client')).toBeUndefined()
  })
  it('the bank chooses the clock, who is told and the reminders', async () => {
    const now = { pause: true, tell_days: 3, remind_days: null, remind_times: 2 }
    get.mockResolvedValue({ now, pending: null }); put.mockResolvedValue({ now, pending: { ...now, remind_days: 4 } })
    await show(<ClientWait />)
    expect(page()).toContain('The client is reminded only when someone at the bank does it.')
    await click('Change'); await set('Remind the client by itself', '4'); await click('Send for approval')
    expect(put).toHaveBeenCalledWith('/institution/client-wait', { ...now, remind_days: 4 })
    expect(page()).toContain('Waiting for a second person'); expect(page()).toContain('every 4 days, at most 2 times'); expect(button('Change')).toBeUndefined()
  })
})

describe('a question to a colleague', () => {
  const q = { id: 't1', pipeline_id: 'd1', stage_id: 's', document_id: null, what: 'Is it signed?', due_on: null, late: false, status: 'open', answer: null, about: 'stage', about_label: 'File', question: true, turn: 'asker',
    messages: [{ by: 'Ravi', body: 'Yes, on page 2', at: '2027-01-04T08:00:00Z' }], assignee_name: 'Ravi', assignee_can_act: true, asked_by_name: 'Sam', consumer_ref: 'x', product_label: null, borrower_name: null,
    is_mine: false, asked_by_me: true, can_finish: true, can_cancel: true, can_pass: true, can_reply: true, waits_for_me: true }
  it('is asked about a step, and the step says whose answer it waits for', async () => {
    get.mockImplementation(async (p: string) => (p === '/tasks/people' ? [{ id: 'p3', name: 'Ravi', team: null, is_me: false }] : []))
    const h = await show(<StageCard stage={step('File', { status: 'active', waiting: { question: { id: 't1', who: 'Ravi', since: '' } }, work: { can_do: true } })} deal={deal()} isActive />)
    expect(h.textContent).toContain('Waiting for Ravi’s answer')
    await click('Ask for clarification')
    expect(page()).toContain('The step stays with who has it')
  })
  it('goes back and forth until who asked is satisfied', async () => {
    get.mockResolvedValue([q])
    await show(<DealTasks pipelineId="d1" closed={false} />)
    expect(page()).toContain('Waiting for you'); expect(page()).toContain('Yes, on page 2'); expect(button('Done')).toBeUndefined()
    const box = document.querySelector('textarea')!
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(box, ' And dated? '); box.dispatchEvent(new Event('input', { bubbles: true })) })
    await click('Reply')
    expect(post).toHaveBeenCalledWith('/tasks/t1/reply', { body: 'And dated?' })
    await click('That answers it')
    expect(post).toHaveBeenLastCalledWith('/tasks/t1/done', { answer: undefined })
  })
})

it('the list shows who has each deal, and finds those nobody has', async () => {
  const row = (id: string, open: object) => ({ id, status: 'active', product_label: 'Growth Fund', consumer_ref: id, deal_amount: 1, deal_rate: 0.1, deal_term_months: 12, current_stage_label: 'x', current_stage_status: 'active', current_sla_due_at: null,
    stages_completed: 1, stages_total: 4, sla_breached: false, started_at: '2026-12-21T00:00:00Z', open_stages: [{ id: `${id}s`, label: 'Suitability', status: 'active', due_at: null, late: false, department_key: 'sales', department: 'Sales', owner: null, for_me: false, ...open }] })
  get.mockImplementation(async (p: string) => (p.startsWith('/pipelines') ? [row('AAA', { owner: 'Rita' }), row('BBB', {})] : p.endsWith('/mine') ? { on: true, me: { away: false, until: null }, departments: [], all: [] } : null))
  const h = await show(<InstitutionPipelines />)
  expect(h.textContent).toContain('Rita'); expect(button('I’m away')).toBeDefined()
  const pick = [...h.querySelectorAll('label')].find((l) => l.textContent?.startsWith('With'))!.querySelector('select')!
  await act(async () => { pick.value = '@nobody'; pick.dispatchEvent(new Event('change', { bubbles: true })) })
  expect(h.textContent).toContain('BBB'); expect(h.textContent).not.toContain('AAA')
})

it('a bank without the add-on reads how to get it, one with it where to start', async () => {
  get.mockResolvedValue({ departments: [], sections: [], fields: [] })
  who.addOn = false
  await show(<StageModal stage={null} first onSave={() => {}} onClose={() => {}} />)
  expect(page()).toContain('Departments are an add-on. Ask Ficium'); expect(document.querySelector('a[href*="departments"]')).toBeNull()
  document.body.innerHTML = ''; who.addOn = true
  await show(<StageModal stage={null} first onSave={() => {}} onClose={() => {}} />)
  expect(document.querySelector('a[href="/setup?section=departments"]')).not.toBeNull()
})

it('a stage of a workflow gets a department, runs beside the one before, and only for some deals', async () => {
  get.mockResolvedValue({ departments: [{ key: 'legal', name: 'Legal' }], sections: [], fields: [{ field: 'amount', kind: 'num', unit: 'money', label: 'Amount' }] })
  const save = vi.fn()
  await show(<StageModal stage={null} first={false} onSave={save} onClose={() => {}} />)
  await set('Stage name', 'Mortgage deed'); await set('Department', 'legal')
  const tick = async (t: string) => { await act(async () => { [...document.querySelectorAll('label')].find((l) => l.textContent === t)!.querySelector('input')!.click() }); await wait() }
  await tick('At the same time as the stage before it'); await tick('Only for some deals')
  await click('Add stage')
  expect(save).not.toHaveBeenCalled(); expect(page()).toContain('enter a number')
  await set('Value', '5,000,000'); await click('Add stage')
  expect(save.mock.calls[0]![0]).toMatchObject({ department: 'legal', alongside: true, only_when: [{ field: 'amount', op: 'gte', value: 5_000_000 }] })
})
