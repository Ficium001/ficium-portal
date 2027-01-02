/** Who may open what: one of the person's departments and the bank's plan must both allow it. */
import { describe, it, expect, vi } from 'vitest'
import { INSTITUTION_MODULE_LIST, LEADS } from '@/shared/lib/modules'

const s = vi.hoisted(() => ({ mine: null as unknown, bank: null as unknown }))
vi.mock('@/shared/hooks/useMyAccess', () => ({ useMyAccess: () => ({ data: s.mine, isLoading: false }) }))
vi.mock('@/institution/hooks/useInstitution', () => ({ useMyInstitution: () => ({ data: s.bank, isLoading: false }) }))
import { useModulesAccess } from './useModuleAccess'

const KEYS = INSTITUTION_MODULE_LIST.map((m) => m.key)
const useOpen = (modules: string[], plan = ['marketplace', 'pipeline', 'inst:doctemplates']) => {
  s.mine = { modules, is_admin: false, departments: [] }; s.bank = { modules: plan }
  const { allowed } = useModulesAccess(KEYS)
  return KEYS.filter((k) => allowed[k])
}
const useLeads = (mine: unknown) => { s.mine = mine; return useModulesAccess([LEADS]).allowed[LEADS] }

describe('module access', () => {
  it('opens only what the departments name', () => {
    expect(useOpen(['inst:bids', 'inst:audit', 'inst:does_not_exist'])).toEqual(['inst:bids', 'inst:audit'])
    expect(useOpen([])).toEqual([])
  })
  it('a wildcard opens every bank page', () => expect(useOpen(['*'])).toEqual(KEYS))
  it('the bank’s plan must include a priced module, whatever the departments say', () => {
    expect(useOpen(['inst:marketplace', 'inst:pipeline', 'inst:bids'], ['pipeline'])).toEqual(['inst:bids', 'inst:pipeline'])
  })
  it('who checks or leads in a department has a team, and so has an administrator', () => {
    const mine = (role: string, is_admin = false) => ({ modules: [], is_admin, departments: role ? [{ key: 'a', name: 'A', role }] : [] })
    expect([useLeads(mine('works')), useLeads(mine('looks')), useLeads(mine('checks')), useLeads(mine('head')), useLeads(mine('', true)), useLeads(null)]).toEqual([false, false, true, true, true, false])
  })
})
