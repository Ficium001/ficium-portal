/** A deal's steps on the bank's side: the progress bar, who has a step, passing it on, sending a deal back, waiting for the client. */
import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const get = vi.fn(); const post = vi.fn(); const put = vi.fn()
vi.mock('@/shared/lib/portalApi', () => ({ portalApi: { get: (p: string) => get(p), post: (p: string, b: unknown) => post(p, b), put: (p: string, b: unknown) => put(p, b) }, PortalApiError: class extends Error {} }))
vi.mock('@/shared/lib/ficiumAuth', () => ({ getTokenPayload: () => ({ user_role: 'institution_admin' }) }))
vi.mock('@/shared/hooks/useModuleAccess', () => ({ useModuleAccess: () => ({ allowed: true, isLoading: false }) }))
import { DealProgress } from './components/DealProgress'
import { StageCard } from './components/StageCard'
import { deal, step } from './components/fixtures'
import { doneAgain, eventWords, timeLeft, together } from './lib/steps'
import { InstitutionPipelines } from './pages/InstitutionPipelines'
import type { StageInstance, StepEvent } from './types/pipeline'
import { DealTasks } from '@/institution/tasks/components/DealTasks'
import { ClientWait } from '@/institution/workflows/ClientWait'
import { StageModal } from '@/institution/workflows/StageModal'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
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
beforeEach(() => { document.body.innerHTML = ''; [get, post, put].forEach((m) => m.mockReset()); post.mockResolvedValue({}) })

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
    get.mockResolvedValue({ people: [{ id: 'p1', name: 'Rita', has_it: false, away: false, can: true, waiting: 2 }, { id: 'p3', name: 'Ravi', has_it: false, away: true, can: true, waiting: 0 }], departments: [] })
    await card(step('Letter', { status: 'active', work: { ...legal, can_take: true, can_give: true, can_do: true } }))
    await click('Take it')
    expect(post).toHaveBeenCalledWith('/pipelines/d1/stages/Letter/owner', { what: 'take' })
    await click('Give to someone')
    expect([...document.querySelectorAll<HTMLOptionElement>('[aria-label="Person"] option')].map((o) => [o.textContent, o.disabled])).toEqual([['Choose a person', true], ['Rita, 2 waiting', false], ['Ravi, 0 waiting, away', true]])
    await set('Person', 'p1'); await click('Give')
    expect(post).toHaveBeenLastCalledWith('/pipelines/d1/stages/Letter/owner', { what: 'give', member_id: 'p1', reason: undefined })
  })
  it('who has it passes it to a colleague, or moves it to a department the workflow allows, saying why', async () => {
    get.mockResolvedValue({ people: [{ id: 'me', name: 'Sam', has_it: true, away: false, can: true, waiting: 1 }, { id: 'p1', name: 'Rita', has_it: false, away: false, can: true, waiting: 2 }], departments: [{ key: 'operations', name: 'Operations' }] })
    await card(step('Letter', { status: 'active', work: { ...legal, owner: 'Sam', mine: true, can_give: true, can_move: true, can_put_back: true, can_do: true } }))
    await click('Pass it to a colleague')
    expect([...document.querySelectorAll('[aria-label="Person"] option')].map((o) => o.textContent)).toEqual(['Choose a person', 'Rita, 2 waiting'])
    await click('Move to another department')
    await set('Department', 'operations')
    expect(button('Move')!.disabled).toBe(true)      // the other department reads why
    await set('Why', 'The deed is registered'); await click('Move')
    expect(post).toHaveBeenLastCalledWith('/pipelines/d1/stages/Letter/owner', { what: 'move', department: 'operations', reason: 'The deed is registered' })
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
  })
  it('tells what happened in words', () => {
    const e = { stage_id: '', stage: '', department: 'Operations', owner: 'Ravi', by: 'Anna', reason: 'On leave', at: '' }
    const say = (what: StepEvent['what'], over: Partial<StepEvent> = {}) => eventWords({ ...e, ...over, what })
    expect([say('given'), say('done', { reason: null }), say('moved', { owner: null }), say('handed_over'), say('handed_over', { owner: null, by: null, reason: null })]).toEqual(
      ['Given to Ravi, by Anna: On leave', 'Finished by Anna', 'Moved to Operations, by Anna: On leave', 'Handed over to Ravi, by Anna: On leave', 'Handed back to the department'])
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
  get.mockImplementation(async (p: string) => (p.startsWith('/pipelines') ? [row('AAA', { owner: 'Rita' }), row('BBB', {})] : p.endsWith('/mine') ? { shared: true, holders: true, me: { away: false, until: null }, departments: [] } : p === '/members/my-access' ? { member_id: 'me', is_admin: false, member_role: 'maker', modules: [], products: null, departments: [] } : null))
  const h = await show(<InstitutionPipelines />)
  expect(h.textContent).toContain('Rita'); expect(button('I’m away')).toBeDefined()
  const pick = [...h.querySelectorAll('label')].find((l) => l.textContent?.startsWith('With'))!.querySelector('select')!
  await act(async () => { pick.value = '@nobody'; pick.dispatchEvent(new Event('change', { bubbles: true })) })
  expect(h.textContent).toContain('BBB'); expect(h.textContent).not.toContain('AAA')
})

const CHOICES = { departments: [{ key: 'legal', name: 'Legal', offers: false, deals: true }, { key: 'sales', name: 'Sales', offers: true, deals: true }, { key: 'audit', name: 'Audit', offers: false, deals: false }],
  gives_steps: true, fields: [{ field: 'amount', kind: 'num', unit: 'money', label: 'Amount' }] }
const tick = async (t: string) => { await act(async () => { [...document.querySelectorAll('label')].find((l) => l.textContent === t)!.querySelector('input')!.click() }); await wait() }

describe('a stage of a workflow', () => {
  it('without the add-on, or without departments, says what it takes', async () => {
    get.mockResolvedValue({ ...CHOICES, gives_steps: false })
    await show(<StageModal stage={null} first onSave={() => {}} onClose={() => {}} />)
    expect(page()).toContain('is part of Work sharing. Ask Ficium.'); expect(document.querySelector('[aria-label="Department"]')).toBeNull()
    document.body.innerHTML = ''; get.mockResolvedValue({ ...CHOICES, departments: [] })
    await show(<StageModal stage={null} first onSave={() => {}} onClose={() => {}} />)
    expect(page()).toContain('add those departments in People and departments')
  })
  it('gets a department, runs beside the one before, and only for some deals', async () => {
    get.mockResolvedValue(CHOICES)
    const save = vi.fn()
    await show(<StageModal stage={null} first={false} onSave={save} onClose={() => {}} />)
    // Only departments that open deals, and whoever made the offer.
    expect([...document.querySelectorAll('[aria-label="Department"] option')].map((o) => o.textContent)).toEqual(['Anyone who works on deals', 'Legal', 'Sales', 'The department that made the offer'])
    await set('Stage name', 'Mortgage deed'); await set('Department', 'legal')
    await tick('At the same time as the stage before it'); await tick('Only for some deals')
    await click('Add stage')
    expect(save).not.toHaveBeenCalled(); expect(page()).toContain('enter a number')
    await set('Value', '5,000,000'); await click('Add stage')
    expect(save.mock.calls[0]![0]).toMatchObject({ department: 'legal', department_rules: null, alongside: true, only_when: [{ field: 'amount', op: 'gte', value: 5_000_000 }] })
  })
  it('goes to another department in some cases, and says what is missing', async () => {
    get.mockResolvedValue(CHOICES)
    const save = vi.fn()
    await show(<StageModal stage={null} first onSave={save} onClose={() => {}} />)
    await set('Stage name', 'Papers'); await set('Department', '@offer'); await click('Another department in some cases')
    await click('Add stage')
    expect(page()).toContain('Exception 1: choose a department.'); expect(save).not.toHaveBeenCalled()
    await set('Department of rule 1', 'legal'); await set('Value', '10000000'); await click('Add stage')
    expect(save.mock.calls[0]![0]).toMatchObject({ department: '@offer', department_rules: [{ department: 'legal', when: [{ field: 'amount', op: 'gte', value: 10_000_000 }] }] })
  })
  it('that anyone does has no exceptions', async () => {
    get.mockResolvedValue(CHOICES)
    const save = vi.fn()
    await show(<StageModal stage={null} first onSave={save} onClose={() => {}} />)
    await set('Stage name', 'Papers'); await set('Department', 'legal'); await click('Another department in some cases'); await set('Department', ''); await click('Add stage')
    expect(save.mock.calls[0]![0]).toMatchObject({ department: null, department_rules: null })
  })
})
