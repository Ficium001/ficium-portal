/** When the bank works (portal-api /institution/work-calendar, db/145): deadlines count only that time. */
import { useQuery } from '@tanstack/react-query'
import { portalApi } from '@/shared/lib/portalApi'

export interface Calendar {
  /** Monday is 1. */
  days: number[]
  from: string; to: string
  /** The public holidays of its country are days off. */
  public: boolean
  /** Public holidays this bank takes on another day, or works (null). */
  changes: Record<string, string | null>
  /** Its own days off. "2027-08-13" is one day, "12-24" is every year. */
  closed: Record<string, string>
}
/** Null: day and night. */
export type Hours = Calendar | null
interface HolidayYear { year: number; days: Record<string, string>; /** By Ficium, against the official list. */ checked: boolean }
export interface CalendarState { calendar: Hours; timezone: string; country: string | null; holidays: HolidayYear[]; pending: { calendar: Hours } | null }

export const CALENDAR_URL = '/institution/work-calendar'
export const CALENDAR_KEY = ['institution', 'work-calendar'] as const
export const HOURS_PAGE = '/setup?section=institution&tab=hours'
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const USUAL: Calendar = { days: [1, 2, 3, 4, 5], from: '08:30', to: '16:30', public: true, changes: {}, closed: {} }

export const useCalendarState = () => useQuery({ queryKey: CALENDAR_KEY, queryFn: () => portalApi.get<CalendarState>(CALENDAR_URL), staleTime: 300_000 })
/** Null too while it loads: nothing is said about working time before it is known. */
export const useHours = (): Hours => useCalendarState().data?.calendar ?? null

/** [1,2,3,4,5] → "Mon to Fri", [1,3] → "Mon, Wed" */
export function daysWords(days: number[]): string {
  const d = [...days].sort((a, b) => a - b)
  if (d.length === 7) return 'Every day'
  return d.length > 2 && d[d.length - 1]! - d[0]! === d.length - 1 ? `${DAYS[d[0]! - 1]} to ${DAYS[d[d.length - 1]! - 1]}` : d.map((x) => DAYS[x - 1]).join(', ')
}
export const hoursWords = (c: Hours) => (c ? `${daysWords(c.days)}, ${c.from} to ${c.to}` : 'Day and night, every day')

/** "12-25" → "25 December, every year"; "2027-02-06" → "Sat 6 February 2027" */
export function dayOffWords(key: string): string {
  const yearly = key.length === 5
  const d = new Date(`${yearly ? `2028-${key}` : key}T12:00:00Z`)
  return yearly ? `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })}, every year`
    : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(',', '')
}
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
/** The public holidays still to come, by date. */
export const comingHolidays = (s: Pick<CalendarState, 'holidays'>, from = today()): [string, string][] =>
  s.holidays.flatMap((y) => Object.entries(y.days)).filter(([day]) => day >= from).sort(([a], [b]) => a.localeCompare(b))
/** Every year first, then by date. */
export const daysOff = (c: Calendar) => Object.entries(c.closed).sort(([a], [b]) => a.length - b.length || a.localeCompare(b))

const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
/** The length of a day, in hours. */
export const dayLength = (c: Hours) => (c ? (minutes(c.to) - minutes(c.from)) / 60 : 24)

const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
/** Time allowed: 48 → "2 days", or "2 working days" where the bank has working hours. Every 24 are one day. */
export function timeAllowed(h: number, c: Hours): string {
  if (!c) return h % 24 === 0 ? many(h / 24, 'day') : many(h, 'hour')
  const d = Math.floor(h / 24), rest = h % 24
  return [d > 0 && many(d, 'working day'), rest > 0 && many(rest, d > 0 ? 'hour' : 'working hour')].filter(Boolean).join(' and ')
}
/** Time spent, counted in hours of work: 5 → "5 h", 20 → "2.5 days" in a bank open eight hours a day. */
export function timeSpent(h: number | string | null, c: Hours): string {
  if (h == null) return '—'
  const day = dayLength(c)
  return Number(h) < 2 * day ? `${Number(h)} h` : `${Math.round((Number(h) / day) * 10) / 10} days`
}
