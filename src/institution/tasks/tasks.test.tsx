/** Giving a colleague something to do on a deal, answering it, and seeing where the deal stands. */
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi, describe, it, expect, afterEach, beforeEach } from 'vitest'
import { DecisionDrawer } from '@/institution/approval-chains/components/DecisionDrawer'
import { DealStanding } from '@/institution/pipeline/components/DealStanding'
import { InstitutionPipelines } from '@/institution/pipeline/pages/InstitutionPipelines'
import type { ApprovalInboxItem } from '@/institution/types/approvalEngine'
import type { PipelineDetail } from '@/institution/pipeline/types/pipeline'
import { AssignTask, type About } from './components/AssignTask'
import { DealTasks } from './components/DealTasks'
import MyTasks from './pages/MyTasks'
import { day, dueWords, today } from './words'
import type { DealTask } from './api'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const api = vi.hoisted(() => ({ replies: {} as Record<string, unknown>, post: vi.fn(), getBlob: vi.fn(), deals: true }))
vi.mock('@/shared/lib/portalApi', () => ({
  portalApi: {
    get: (path: string) => (path in api.replies ? Promise.resolve(api.replies[path]) : Promise.reject(new Error(`no ${path}`))),
    post: (...a: unknown[]) => api.post(...a),
    getBlob: (...a: unknown[]) => api.getBlob(...a),
  },
  PortalApiError: class extends Error {},
}))
vi.mock('@/shared/hooks/useModuleAccess', () => ({ useModuleAccess: () => ({ allowed: api.deals, isLoading: false }) }))

const task = (over: Partial<DealTask> = {}): DealTask => ({
  id: 't1', pipeline_id: 'd1', stage_id: null, document_id: null, what: 'Call the client', due_on: null, late: false, status: 'open', answer: null,
  about: 'deal', about_label: null, assignee_name: 'Sha', assignee_can_act: true, asked_by_name: 'Nam', consumer_ref: '1A2B3C4D', product_label: 'Home Loan',
  borrower_name: 'Zoë', is_mine: false, asked_by_me: true, can_finish: false, can_cancel: true, can_pass: true, question: false, turn: null, messages: [], can_reply: false, waits_for_me: over.is_mine ?? false, ...over,
})
const PEOPLE = [{ id: 'm1', name: 'Kis', team: 'Legal', is_me: false }, { id: 'm2', name: 'Nam', team: 'Sales', is_me: true }, { id: 'm3', name: 'Sha', team: null, is_me: false }]

let root: Root
let host: HTMLDivElement
const settle = async () => { for (let n = 0; n < 4; n++) await act(async () => { await new Promise((r) => setTimeout(r, 0)) }) }
async function render(node: ReactNode) {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  await act(async () => { root.render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter>{node}</MemoryRouter></QueryClientProvider>) })
  await settle()
}
beforeEach(() => { api.replies = { '/tasks/people': PEOPLE }; api.deals = true; api.post.mockReset().mockResolvedValue({}); api.getBlob.mockReset() })
afterEach(() => { act(() => root.unmount()); host.remove() })

const text = () => host.textContent ?? ''
const buttons = () => [...host.querySelectorAll('button')].map((b) => b.textContent?.trim()).filter(Boolean)
const press = async (name: string) => {
  const b = [...host.querySelectorAll('button')].filter((x) => x.textContent?.trim() === name).at(-1)
  if (!b) throw new Error(`no button ${name} in ${buttons().join(' | ')}`)
  await act(async () => { b.click() })
  await settle()
}
const type = (el: Element, value: string) => act(() => {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
})
const key = (el: Element, k: string) => act(() => { el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })) })
const who = () => host.querySelector('[role=combobox]')!
const listed = () => [...host.querySelectorAll('[role=option]')].map((o) => o.textContent)
const inDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d }

describe('assigning a task', () => {
  const open = async (about?: About) => { await render(<AssignTask pipelineId="d1" about={about} />); await press('Assign') }

  it('finds people by name or team and sends one request for all of them', async () => {
    await open()
    expect(listed()).toEqual(['Kis, Legal', 'Nam (me), Sales', 'Sha'])
    type(who(), 'legal')
    expect(listed()).toEqual(['Kis, Legal'])
    key(who(), 'Enter')
    key(who(), 'ArrowUp')          // round to the last one
    key(who(), 'Enter')
    type(host.querySelector('textarea')!, '  Get the deed  ')
    await press('Assign to 2 people')
    expect(api.post).toHaveBeenCalledWith('/pipelines/d1/tasks', { people: ['m1', 'm3'], what: 'Get the deed', due_on: undefined, stage_id: undefined, document_id: undefined })
    expect(host.querySelector('[role=dialog]')).toBeNull()
  })

  it('takes a person off again, with the keyboard or the cross', async () => {
    await open()
    key(who(), 'Enter'); type(who(), 'sha'); key(who(), 'Enter')
    expect(host.querySelectorAll('[aria-label^="Remove"]')).toHaveLength(2)
    key(who(), 'Backspace')
    act(() => { host.querySelector<HTMLButtonElement>('[aria-label="Remove Kis"]')!.click() })
    await press('Assign')
    expect(text()).toContain('Pick at least one person.')
    expect(api.post).not.toHaveBeenCalled()
  })

  it('needs something to do, and shows what the server refuses', async () => {
    await open()
    key(who(), 'Enter')
    await press('Assign')
    expect(text()).toContain('Say what needs doing.')
    api.post.mockRejectedValue(new Error('This deal is closed.'))
    type(host.querySelector('textarea')!, 'Call')
    await press('Assign')
    expect(text()).toContain('This deal is closed.')
  })

  it("offers a stage's own deadline, unless it has passed", async () => {
    const at = inDays(3)
    await open({ label: 'Valuation', stageId: 's1', what: 'Finish this stage', dueAt: at.toISOString() })
    expect(text()).toContain('About Valuation')
    key(who(), 'Enter')
    await press('Assign')
    const local = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`
    expect(api.post).toHaveBeenCalledWith('/pipelines/d1/tasks', expect.objectContaining({ stage_id: 's1', what: 'Finish this stage', due_on: local }))
    act(() => root.unmount()); host.remove()
    await open({ dueAt: inDays(-2).toISOString() })
    expect(host.querySelector<HTMLInputElement>('input[type=date]')!.value).toBe('')
    expect(host.querySelector<HTMLInputElement>('input[type=date]')!.min).toBe(today())
  })
})

describe("a deal's tasks", () => {
  const show = (tasks: DealTask[], closed = false) => { api.replies['/pipelines/d1/tasks'] = tasks; return render(<DealTasks pipelineId="d1" closed={closed} />) }

  it('says who has what, by when, and what was answered', async () => {
    await show([
      task({ due_on: '2026-12-21', late: true, about: 'document', about_label: 'Payslips' }),
      task({ id: 't2', what: 'Check it', is_mine: true, asked_by_me: false, can_finish: true, can_cancel: false }),
      task({ id: 't3', what: 'Old one', status: 'done', answer: 'Valued at 4.2 million', can_cancel: false, can_pass: false }),
      task({ id: 't4', what: 'Gone', status: 'closed', can_cancel: false, can_pass: false }),
    ])
    expect(text()).toContain('With Sha, asked by you, about Payslips, late, was due 21 Dec')
    expect(text()).toContain('With you, asked by Nam')
    expect(text()).toContain('Finished tasks (2)')
    expect(text()).toContain('Valued at 4.2 million')
    expect(text()).toContain('Closed, no longer needed')
    expect(buttons()).toEqual(['Ask', 'Assign a task', 'Pass on', 'Cancel', 'Done', 'Pass on'])
  })

  it('points out somebody who can no longer do it', async () => {
    await show([task({ assignee_can_act: false })])
    expect(text()).toContain('Sha can no longer work on deals. Pass it on.')
  })

  it('answers, passes on and cancels', async () => {
    await show([task({ is_mine: true, asked_by_me: false, can_finish: true })])
    await press('Done')
    type(host.querySelector('textarea')!, ' She pays on Monday ')
    await press('Mark as done')
    expect(api.post).toHaveBeenLastCalledWith('/tasks/t1/done', { answer: 'She pays on Monday' })
    await press('Pass on')
    key(who(), 'Enter'); type(who(), 'sha'); key(who(), 'Enter')      // one person: the last choice counts
    await press('Pass on')
    expect(api.post).toHaveBeenLastCalledWith('/tasks/t1/pass', { to: 'm3' })
    await press('Cancel')
    await press('Cancel task')
    expect(api.post).toHaveBeenLastCalledWith('/tasks/t1/cancel', {})
  })

  it('asks nothing more of a closed deal', async () => {
    await show([], true)
    expect(text()).toBe('')
  })
})

describe('my tasks', () => {
  it('shows mine, then what I asked for, and the finished ones on request', async () => {
    api.replies['/tasks?view=mine&state=open'] = [task({ is_mine: true, asked_by_me: false, can_finish: true, late: true, due_on: '2026-12-21' })]
    api.replies['/tasks?view=asked&state=open'] = []
    api.replies['/tasks?view=asked&state=closed'] = [task({ status: 'done', answer: 'Yes' })]
    await render(<MyTasks />)
    expect(host.querySelector('a[href="/deals/d1"]')?.textContent).toBe('Zoë')
    expect(text()).toContain('21 Dec, late')
    await press('I asked for')
    expect(text()).toContain('You are not waiting for anybody')
    await press('Show finished tasks')
    expect(text()).toContain('Answer: Yes')
  })
})

describe('where a deal stands', () => {
  const STANDING = { headline: 'Client documents: under way since 21 Dec.', tone: 'going', stage: 'Client documents', number: 1, of: 6, since: '2026-12-21', due: null, waiting_for: 'the client', holding: ['Payslips: not received yet.'], then: 'Credit decision' }
  const deal = (stage: object) => ({ id: 'd1', status: 'active', stages: [{ id: 's1', label: 'Client documents', status: 'active', approval_route: false, sla_due_at: null, work: { department_key: null }, ...stage }] }) as unknown as PipelineDetail

  it('says it in words, and lets somebody be given the stage', async () => {
    api.replies['/pipelines/d1/standing'] = STANDING
    await render(<DealStanding deal={deal({})} />)
    for (const words of [STANDING.headline, '1 of 6', 'the client', 'Payslips: not received yet.', 'Credit decision']) expect(text()).toContain(words)
    await press('Assign this stage')
    expect(host.querySelector('textarea')!.value).toBe('Finish this stage')
  })

  it('names nobody when nobody has it; the second check can be given to a person, a credit approval cannot', async () => {
    api.replies['/pipelines/d1/standing'] = { ...STANDING, waiting_for: null }
    await render(<DealStanding deal={deal({ status: 'awaiting_approval' })} />)
    expect(text()).toContain('Nobody in particular')
    await press('Assign this stage')
    expect(host.querySelector('textarea')!.value).toBe('Check and approve this stage')
    act(() => root.unmount()); host.remove()
    await render(<DealStanding deal={deal({ status: 'awaiting_approval', approval_route: true })} />)
    expect(buttons()).toEqual([])
  })

  it('stays out of the way when it cannot be read', async () => {
    await render(<DealStanding deal={deal({})} />)
    expect(text()).toBe('')
  })
})

describe('the deals list', () => {
  const summary = (over: object) => ({ id: 'd1', status: 'active', product_label: 'Home Loan', consumer_ref: 'AAA', deal_amount: 1, deal_rate: 0.1, deal_term_months: 12, current_stage_label: 'Docs', current_stage_status: 'active',
    current_sla_due_at: null, stages_completed: 0, stages_total: 6, sla_breached: false, started_at: '2026-12-21T00:00:00Z', open_stages: [], ...over })
  it('shows who has something to do on each, and only mine when asked', async () => {
    api.replies['/pipelines?status=active'] = [summary({ tasked: ['Nam', 'Sha'], tasked_me: true }), summary({ id: 'd2', consumer_ref: 'BBB', tasked: ['Sha'], tasked_me: false }), summary({ id: 'd3', consumer_ref: 'CCC' })]
    await render(<InstitutionPipelines />)
    expect(text()).toContain('Nam, Sha')
    const pick = [...host.querySelectorAll('label')].find((l) => l.textContent?.startsWith('With'))!.querySelector('select')!
    expect([...pick.options].map((o) => o.label)).toEqual(['All', 'Me', 'Nam', 'Sha'])
    act(() => { pick.value = '@me'; pick.dispatchEvent(new Event('change', { bubbles: true })) })
    expect(text()).toContain('AAA')
    expect(text()).not.toContain('BBB')
  })
})

describe('deciding credit', () => {
  const item = { instance_id: 'i1', stage_instance_id: 'si1', stage_name: 'Credit committee', stage_type: 'single', entity_type: 'facility', my_vote: null,
    entity_snapshot: { pipeline_id: 'd1', consumer_ref: '1A2B3C4D', amount: 1000, currency: 'MUR', rate: 0.0875, term_months: 60 } } as unknown as ApprovalInboxItem

  it('shows the rate as a percentage and gives the report to an approver without Deals', async () => {
    api.deals = false
    api.getBlob.mockResolvedValue(new Blob(['%PDF']))
    const save = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} })
    await render(<DecisionDrawer item={item} onClose={() => {}} />)
    expect(text()).toContain('8.75%')
    expect(host.querySelector('a[href="/deals/d1"]')).toBeNull()
    await press('Proposal report')
    expect(api.getBlob).toHaveBeenCalledWith('/pipelines/d1/report.pdf')
    expect(save).toHaveBeenCalledOnce()
    save.mockRestore()
  })

  it('says why when the report cannot be made, and links to the deal for those who may open it', async () => {
    api.getBlob.mockRejectedValue(new Error('You need access to Deals for this.'))
    await render(<DecisionDrawer item={item} onClose={() => {}} />)
    expect(host.querySelector('a[href="/deals/d1"]')).not.toBeNull()
    await press('Proposal report')
    expect(host.querySelector('[role=alert]')?.textContent).toContain('You need access to Deals')
  })
})

describe('days', () => {
  it('a day is that day wherever the reader is', () => {
    expect(day('2026-12-28')).toMatch(/28/)
    expect(day('2027-01-01')).toMatch(/1 Jan|Jan 1/)
    expect(dueWords(task({ due_on: '2026-12-28' }))).toBe('due 28 Dec')
    expect(dueWords(task())).toBe('')
    expect(today()).toMatch(/^\d{4}-\d\d-\d\d$/)
  })
})
