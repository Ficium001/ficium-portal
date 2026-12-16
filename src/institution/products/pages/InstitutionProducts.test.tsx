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
    { id: 'p-pl', code: 'personal_loan', label: 'Personal Loan', family_label: 'Loans' },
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
    const rows = [...el.querySelectorAll('[role="button"]')].map((r) => r.textContent ?? '')
    expect(rows.find((t) => t.includes('Personal Loan'))).toContain('Licensed')
    expect(rows.find((t) => t.includes('Home Loan'))).toContain('Not licensed')
  })
})
