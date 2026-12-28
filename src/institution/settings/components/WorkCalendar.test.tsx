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

const WEEK: Calendar = { days: [1, 2, 3, 4, 5], from: '08:30', to: '16:30', closed: { '2027-02-06': 'Chinese New Year' } }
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
    await render({ calendar: null, timezone: 'Indian/Mauritius', pending: null })
    expect(el.textContent).toContain('Day and night, every day')
    await click('Set working hours'); await click('Sat'); await type('To', '17:00')
    await type('Date', '2027-12-25'); await type('Name of the day off', ' Christmas ')
    await act(async () => { el.querySelector<HTMLInputElement>('input[type=checkbox]')!.click() }); await click('Add')
    const calendar = { days: [1, 2, 3, 4, 5, 6], from: '08:30', to: '17:00', closed: { '12-25': 'Christmas' } }
    api.put.mockResolvedValue({ calendar: null, timezone: 'Indian/Mauritius', pending: { calendar } })
    await click('Send for approval')
    expect(api.put).toHaveBeenCalledWith('/institution/work-calendar', { calendar })
    expect(el.textContent).toContain('second person to approve: Mon to Sat, 08:30 to 17:00, with 1 day off')
    expect(button('Set working hours')).toBeUndefined()
  })
  it('sends nothing unchanged or impossible', async () => {
    await render({ calendar: WEEK, timezone: 'Indian/Mauritius', pending: null })
    await click('Change')
    expect(button('Send for approval')!.disabled).toBe(true)
    await type('To', '08:00'); expect(el.textContent).toContain('an hour or more after it starts'); expect(button('Send for approval')!.disabled).toBe(true)
    await type('To', '16:30'); await click('Remove Chinese New Year'); expect(button('Send for approval')!.disabled).toBe(false)
  })
  it('is read-only for everyone but an administrator', async () => {
    who.role = 'member'
    await render({ calendar: WEEK, timezone: 'Indian/Mauritius', pending: null })
    expect(el.textContent).toContain('Mon to Fri, 08:30 to 16:30'); expect(el.textContent).toContain('Chinese New Year'); expect(button('Change')).toBeUndefined()
  })
})
