/** Products: "Licensed" follows the bank's own product licences (product_config), not the marketplace module. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { vi, describe, it, expect, afterEach, beforeEach } from 'vitest'

const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }))
vi.mock('@/shared/lib/portalApi', () => ({ portalApi: api, PortalApiError: class extends Error {} }))
vi.mock('@/institution/hooks/useInstitution', () => ({
  useProducts: () => ({ isLoading: false, data: [
    { id: 'p-pl', code: 'personal_loan', label: 'Personal Loan', family_label: 'Loans', pricing: 'instalment_loan' },
    { id: 'p-hl', code: 'home_loan', label: 'Home Loan', family_label: 'Loans' },
  ] }),
  useBenefits: () => ({ isLoading: false, data: [] }),
  useBenefitCategories: () => ({ data: [] }),
  useCreateBenefit: () => ({}), useUpdateBenefit: () => ({}), useDeactivateBenefit: () => ({}),
}))
vi.mock('@/shared/hooks/useModuleAccess', () => ({ useModulesAccess: () => ({ allowed: {}, isLoading: false }) }))

import InstitutionProducts from './InstitutionProducts'

let root: Root; let el: HTMLDivElement
beforeEach(() => { el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el) })
afterEach(() => { act(() => root.unmount()); el.remove(); vi.resetAllMocks() })

describe('InstitutionProducts', () => {
  it('marks only products the bank is licensed for', async () => {
    api.get.mockResolvedValue([{ product_id: 'p-pl', enabled: true, min_rate: null, max_rate: null,
      min_amount: null, max_amount: null, min_term_months: null, max_term_months: null }])
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    await act(async () => {
      root.render(<QueryClientProvider client={qc}><MemoryRouter><InstitutionProducts /></MemoryRouter></QueryClientProvider>)
    })
    await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
    const rows = [...el.querySelectorAll('tbody tr')].map((r) => r.textContent ?? '')
    expect(rows.find((t) => t.includes('Personal Loan'))).toContain('Licensed')
    expect(rows.find((t) => t.includes('Home Loan'))).toContain('Not licensed')
  })
  it('saves the share of income as a clean fraction, with the other limits', async () => {
    api.get.mockResolvedValue([{ product_id: 'p-pl', enabled: true, min_rate: null, max_rate: null, max_repayment_share: '0.4000',
      min_amount: null, max_amount: 900000, min_term_months: null, max_term_months: null }])
    api.put.mockResolvedValue({ pending: true, status: 'pending_approval', action_id: 'a' })
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })
    await act(async () => { root.render(<QueryClientProvider client={qc}><MemoryRouter><InstitutionProducts /></MemoryRouter></QueryClientProvider>) })
    await tick()
    const row = [...el.querySelectorAll('tbody tr')].find((r) => r.textContent?.includes('Personal Loan'))!
    await act(async () => { (row.querySelector('button') ?? row as HTMLElement).click() }); await tick()
    const box = el.querySelector('[aria-label^="Repayments"]') as HTMLInputElement
    expect(box.value).toBe('40')
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(box, '35.7'); box.dispatchEvent(new Event('input', { bubbles: true })) })
    await act(async () => { [...el.querySelectorAll('button')].find((b) => b.textContent === 'Save limits')!.click() }); await tick()
    expect(api.put).toHaveBeenCalledWith('/institution/product-limits/p-pl', expect.objectContaining({ max_repayment_share: 0.357, max_amount: 900000 }))
  })
})
