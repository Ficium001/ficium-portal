import { locale } from '@/shared/lib/market'
import type { DealTask } from './api'

/** 28 Dec, from YYYY-MM-DD. Read as that day wherever the reader is, not as midnight in London. */
export const day = (iso: string) => {
  const [y = 0, m = 1, d = 1] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })
}

/** due 28 Dec, or late, was due 21 Dec. */
export const dueWords = (t: DealTask) => (t.due_on ? `${t.late ? 'late, was ' : ''}due ${day(t.due_on)}` : '')

/** Today as YYYY-MM-DD where the reader is. */
export const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const STATE: Record<DealTask['status'], string> = { open: 'Open', done: 'Done', cancelled: 'Cancelled', closed: 'Closed, no longer needed' }

export const reason = (e: unknown) => (e instanceof Error ? e.message : "That didn't go through. Try again.")
