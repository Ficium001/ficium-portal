/** The bank's working hours: what deadlines count, days off, and the second person. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }))
const who = vi.hoisted(() => ({ role: 'institution_admin' }))
vi.mock('@/shared/lib/portalApi', () => ({ portalApi: api, PortalApiError: class extends Error {} }))
vi.mock('@/shared/lib/ficiumAuth', () => ({ getTokenPayload: () => ({ user_role: who.role }) }))
import { WorkCalendar } from './WorkCalendar'
import { dayOffWords, daysWords, timeAllowed, timeSpent, type Calendar } from '../lib/workCalendar'

const WEEK: Calendar = { days: [1, 2, 3, 4, 5], from: '08:30', to: '16:30', public: true, changes: {}, closed: { '2027-02-06': 'Staff day' } }
const REST = { timezone: 'Indian/Mauritius', country: 'Mauritius', pending: null, holidays: [{ year: 2099, checked: true, days: { '2099-03-12': 'National Day', '2099-04-08': 'Eid-Ul-Fitr' } }, { year: 2100, checked: false, days: { '2100-01-01': 'New Year' } }] }
let root: Root; let el: HTMLDivElement
beforeEach(() => { who.role = 'institution_admin'; el = document.body.appendChild(document.createElement('div')); root = createRoot(el) })
afterEach(() => { act(() => root.unmount()); el.remove(); vi.resetAllMocks() })
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })
async function render(state: unknown) {
  api.get.mockResolvedValue(state)
  await act(async () => { root.render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><WorkCalendar /></QueryClientProvider>) })
  await settle()
}
const button = (t: string) => [...el.querySelectorAll('button')].find((b) => b.textContent === t || b.getAttribute('aria-label')?.startsWith(t))
const click = async (t: string) => { await act(async () => { button(t)!.click() }); await settle() }
async function type(label: string, v: string) {
  const i = el.querySelector<HTMLInputElement>(`[aria-label="${label}"]`)!
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })) })
}

describe('in words', () => {
  it('24 hours allowed are one working day', () => {
    expect([48, 24, 8, 28].map((h) => timeAllowed(h, WEEK))).toEqual(['2 working days', '1 working day', '8 working hours', '1 working day and 4 hours'])
    expect([48, 24, 1, 28].map((h) => timeAllowed(h, null))).toEqual(['2 days', '1 day', '1 hour', '28 hours'])
  })
  it('time spent is in the bank’s own days', () => {
    expect([5, 20, '16', null].map((h) => timeSpent(h, WEEK))).toEqual(['5 h', '2.5 days', '2 days', '—'])
    expect(timeSpent(100, null)).toBe('4.2 days')
  })
  it('names days and days off', () => {
    expect([[1, 2, 3, 4, 5], [6, 1], [1, 2, 3, 4, 5, 6, 7], [3]].map(daysWords)).toEqual(['Mon to Fri', 'Mon, Sat', 'Every day', 'Wed'])
    expect(dayOffWords('2027-02-06')).toBe('Sat 6 February 2027'); expect(dayOffWords('12-25')).toBe('25 December, every year')
  })
})

describe('Working hours', () => {
  it('sets them with a day off every year, and waits for a second person', async () => {
    await render({ calendar: null, ...REST })
    expect(el.textContent).toContain('Day and night, every day')
    await click('Set working hours'); await click('Sat'); await type('To', '17:00')
    await type('Date', '2027-12-25'); await type('Name of the day off', ' Christmas ')
    await act(async () => { el.querySelector<HTMLInputElement>('input[aria-label="Every year"]')!.click() }); await click('Add')
    const calendar = { days: [1, 2, 3, 4, 5, 6], from: '08:30', to: '17:00', public: true, changes: {}, closed: { '12-25': 'Christmas' } }
    api.put.mockResolvedValue({ calendar: null, ...REST, pending: { calendar } })
    await click('Send for approval')
    expect(api.put).toHaveBeenCalledWith('/institution/work-calendar', { calendar })
    expect(el.textContent).toContain('second person to approve: Mon to Sat, 08:30 to 17:00, public holidays off, 1 day off of your own')
    expect(button('Set working hours')).toBeUndefined()
  })
  it('sends nothing unchanged or impossible', async () => {
    await render({ calendar: WEEK, ...REST })
    await click('Change')
    expect(button('Send for approval')!.disabled).toBe(true)
    await type('To', '08:00'); expect(el.textContent).toContain('an hour or more after it starts'); expect(button('Send for approval')!.disabled).toBe(true)
    await type('To', '16:30'); await click('Remove Staff day'); expect(button('Send for approval')!.disabled).toBe(false)
  })
  it('has the public holidays by itself, and the bank moves or works the ones it wants', async () => {
    await render({ calendar: WEEK, ...REST })
    expect(el.textContent).toContain('Public holidays in Mauritius'); expect(el.textContent).toContain('2100: not yet checked')
    await click('Change')
    const pick = async (label: string, v: string) => {
      const s = [...el.querySelectorAll('select')].find((x) => x.getAttribute('aria-label')!.startsWith(label))!
      await act(async () => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(s, v); s.dispatchEvent(new Event('change', { bubbles: true })) })
    }
    await pick('National Day', 'work'); await pick('Eid-Ul-Fitr', 'move')
    expect(button('Send for approval')!.disabled).toBe(true); expect(el.textContent).toContain('Choose the other day')
    await type('Eid-Ul-Fitr: the other day', '2099-04-10')
    const calendar = { ...WEEK, changes: { '2099-03-12': null, '2099-04-08': '2099-04-10' } }
    api.put.mockResolvedValue({ calendar, ...REST })
    await click('Send for approval')
    expect(api.put).toHaveBeenCalledWith('/institution/work-calendar', { calendar })
    expect(el.textContent).toContain('You work that day'); expect(el.textContent).toContain('Taken on Fri 10 April 2099')
  })
  it('is read-only for everyone but an administrator', async () => {
    who.role = 'member'
    await render({ calendar: WEEK, ...REST })
    expect(el.textContent).toContain('Mon to Fri, 08:30 to 16:30'); expect(el.textContent).toContain('Staff day'); expect(button('Change')).toBeUndefined()
  })
})
