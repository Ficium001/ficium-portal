/** Who may open what: the group's permissions and the bank's plan must both allow it. */
import { describe, it, expect, vi } from 'vitest'
import { INSTITUTION_MODULE_LIST } from '@/shared/lib/modules'

const s = vi.hoisted(() => ({ group: null as unknown, bank: null as unknown }))
vi.mock('@/shared/hooks/useMyGroup', () => ({ useMyGroup: () => ({ data: s.group, isLoading: false }) }))
vi.mock('@/institution/hooks/useInstitution', () => ({ useMyInstitution: () => ({ data: s.bank, isLoading: false }) }))
import { useModulesAccess } from './useModuleAccess'

const KEYS = INSTITUTION_MODULE_LIST.map((m) => m.key)
const useOpen = (perms: string[], type: 'institution' | 'admin' = 'institution', modules = ['marketplace', 'pipeline', 'inst:doctemplates', 'inst:sections', 'inst:departments']) => {
  s.group = { module_permissions: perms, user_type: type }; s.bank = { modules }
  const { allowed } = useModulesAccess(KEYS)
  return KEYS.filter((k) => allowed[k])
}

describe('module access', () => {
  it('opens only what the group names', () => {
    expect(useOpen(['inst:bids', 'inst:audit', 'inst:does_not_exist'])).toEqual(['inst:bids', 'inst:audit'])
    expect(useOpen([])).toEqual([])
  })
  it('a wildcard opens every bank page for a bank user, and none for Ficium staff', () => {
    expect(useOpen(['*'])).toEqual(KEYS)
    expect(useOpen(['*'], 'admin')).toEqual([])
  })
  it('the bank’s plan must include a priced module, whatever the group says', () => {
    expect(useOpen(['inst:marketplace', 'inst:pipeline', 'inst:bids'], 'institution', ['pipeline'])).toEqual(['inst:bids', 'inst:pipeline'])
  })
})
