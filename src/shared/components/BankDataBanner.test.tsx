/** The notice while an on-premise bank's database does not answer: it comes with an answer and goes with one. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { noteBankData } from '@/shared/lib/bankData'
import BankDataBanner from './BankDataBanner'

let root: Root; let el: HTMLDivElement
const qc = new QueryClient()
const again = vi.spyOn(qc, 'invalidateQueries').mockResolvedValue()
const said = (value?: string) => act(() => noteBankData(new Headers(value ? { 'Ficium-Bank-Data': value } : {})))
beforeEach(() => {
  vi.useFakeTimers(); again.mockClear()
  el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el)
  act(() => { root.render(<QueryClientProvider client={qc}><MemoryRouter><BankDataBanner manage="/setup?tab=on-premise" /></MemoryRouter></QueryClientProvider>) })
})
afterEach(() => { said('ok'); act(() => root.unmount()); el.remove(); vi.useRealTimers() })

it('is not there for a bank whose data is at Ficium', () => {
  said()
  expect(el.textContent).toBe('')
  act(() => { vi.advanceTimersByTime(120_000) })
  expect(again).not.toHaveBeenCalled()
})

it('says why, asks again, and goes when the details are back', () => {
  said('not_reachable')
  expect(el.textContent).toContain('Your bank’s database can’t be reached.')
  expect(el.querySelector('a')?.getAttribute('href')).toBe('/setup?tab=on-premise')
  said()                                                  // an answer that needed nothing from the bank
  expect(el.textContent).toContain('can’t be reached')
  act(() => { vi.advanceTimersByTime(31_000) })
  expect(again).toHaveBeenCalledTimes(1)
  said('hourly_limit')
  expect(el.textContent).toContain('own limit on how many clients')
  again.mockClear()
  said('ok')
  expect(el.textContent).toBe('')
  expect(again).toHaveBeenCalledTimes(1)                  // pages read meanwhile are read again
  act(() => { vi.advanceTimersByTime(120_000) })
  expect(again).toHaveBeenCalledTimes(1)
})
