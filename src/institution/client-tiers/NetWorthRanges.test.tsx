import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'

const get = vi.fn(); const put = vi.fn()
vi.mock('@/shared/lib/portalApi', () => ({ portalApi: { get: (p: string) => get(p), put: (p: string, b: unknown) => put(p, b) }, PortalApiError: class extends Error {} }))
import { JointFigures } from './components/JointFigures'
import { NetWorthRanges } from './components/NetWorthRanges'
import { ConditionRow } from './components/Conditions'
import { conditionWords, newCond, tierReasons, type Field } from './lib/tiers'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const state = { limits: [3000000, 30000000], own: true, starting: [500000], used_by: [{ name: 'Client tiers', amount: 30000000 }], can_change: true, pending: null, history: [] }
const field: Field = { field: 'net_worth', kind: 'num', unit: 'money', label: 'Net worth', choices: [3000000, 30000000] }
const wait = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })
async function show(ui: React.ReactNode) {
  const h = document.createElement('div'); document.body.appendChild(h)
  await act(async () => { createRoot(h).render(<QueryClientProvider client={new QueryClient()}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>) })
  await wait(); await wait()
  return h
}
const click = async (h: ParentNode, t: string) => { await act(async () => { [...h.querySelectorAll('button')].find((b) => b.textContent === t)!.click() }); await wait() }
async function type(h: ParentNode, label: string, v: string) {
  const el = h.querySelector(`[aria-label="${label}"]`) as HTMLInputElement
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) })
}
beforeEach(() => { document.body.innerHTML = ''; get.mockReset(); put.mockReset() })

it('shows the bank’s ranges and sends its own limits, lowest first', async () => {
  get.mockResolvedValue(state); put.mockResolvedValue({ pending: true })
  const h = await show(<NetWorthRanges />)
  expect([...h.querySelectorAll('li')].map((l) => l.textContent)).toEqual(['Below 0', '0 to 3,000,000', '3,000,000 to 30,000,000', '30,000,000 or more'])
  expect(h.textContent).toContain('30,000,000 (Client tiers)')
  await click(h, 'Change ranges'); await click(h, 'Add a limit'); await type(h, 'Limit 3', '12,000,000'); await click(h, 'Send for approval')
  expect(put).toHaveBeenCalledWith('/institution/net-worth-ranges', { limits: [3000000, 12000000, 30000000], reason: null })
  expect(h.textContent).toContain('when a second person approves')
})
it('shows nothing on an older API', async () => {
  get.mockRejectedValue(new Error('404'))
  expect((await show(<NetWorthRanges />)).textContent).toBe('')
})
it('a rule on net worth picks from the bank’s limits, and its reason names the range', async () => {
  const h = await show(<ConditionRow c={newCond(field)} fields={[field]} onChange={() => {}} onRemove={() => {}} />)
  expect([...h.querySelectorAll('[aria-label="Value"] option')].map((o) => o.textContent)).toEqual(['Choose', '0', '3,000,000', '30,000,000'])
  expect(conditionWords({ field: 'net_worth', op: 'gte', value: 30000000 })).toBe('Net worth: at least MUR 30,000,000')
  const why = tierReasons({ source: 'bank', code: 'B', name: 'Core', met: [], missed: [{ code: 'A', name: 'Wealth', failed: [{ field: 'net_worth', op: 'gte', value: 30000000, actual: '3M-30M' }] }] })
  expect(JSON.stringify(why)).toContain('Net worth is 3M-30M, needs at least MUR 30,000,000')
})

it('sends whose figures count on a joint request for approval', async () => {
  get.mockResolvedValue({ figures: 'together', pending: null, can_change: true }); put.mockResolvedValue({})
  const h = await show(<JointFigures />)
  expect(h.textContent).toContain('Everyone together.')
  await click(h, 'Change')
  expect([...h.querySelectorAll('button')].find((b) => b.textContent === 'Send for approval')!.disabled).toBe(true)
  await act(async () => { h.querySelectorAll<HTMLInputElement>('input[type=radio]')[1]!.click() })
  await click(h, 'Send for approval')
  expect(put).toHaveBeenCalledWith('/institution/joint-requests', { figures: 'first' })
})
it('leaves whose figures count alone for others, and on an older API', async () => {
  get.mockResolvedValue({ figures: 'first', pending: 'together', can_change: false })
  const h = await show(<JointFigures />)
  expect(h.textContent).toMatch(/The first person only.*everyone together/s)
  expect(h.querySelector('button')).toBeNull()
  get.mockRejectedValue(new Error('404'))
  expect((await show(<JointFigures />)).textContent).toBe('')
})
