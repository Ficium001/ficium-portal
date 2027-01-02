// =============================================================
// Ficium Portal — module access check
//
// `RequireModule` in app/routes.tsx gates whole ROUTES. This hook applies the
// same rule to controls rendered INSIDE a page the user is already allowed to
// see, where a redirect would be the wrong response.
//
// Both checks must stay identical, which is why the logic lives here and
// RequireModule consumes it rather than keeping its own copy.
//
// Two independent gates, both of which must pass:
//   Access      — one of the person's departments opens it (an administrator opens everything)
//   Entitlement — the institution's pricing plan includes the module
// =============================================================
import { useMyAccess } from '@/shared/hooks/useMyAccess'
import { useMyInstitution } from '@/institution/hooks/useInstitution'
import { LEADS, MODULE_ENTITLEMENT_KEY } from '@/shared/lib/modules'

export interface ModuleAccess {
  /** True once both pass. */
  allowed: boolean
  /** True while either underlying query is still resolving. */
  isLoading: boolean
}

export function useModuleAccess(moduleKey: string): ModuleAccess {
  const many = useModulesAccess([moduleKey])
  return { allowed: many.allowed[moduleKey] ?? false, isLoading: many.isLoading }
}

export interface ModulesAccess {
  /** Per-key result; false while loading. */
  allowed:   Record<string, boolean>
  isLoading: boolean
}

/**
 * Same rule as useModuleAccess, for several keys at once (hub pages that
 * show one tab per module). One access query, at most one institution query.
 */
export function useModulesAccess(moduleKeys: readonly string[]): ModulesAccess {
  const { data: mine, isLoading: mineLoading } = useMyAccess()
  const needsEntitlement = moduleKeys.some((k) => !!MODULE_ENTITLEMENT_KEY[k])
  const { data: myInstitution, isLoading: instLoading } = useMyInstitution({
    enabled: needsEntitlement,
  })

  const isLoading = mineLoading || (needsEntitlement && instLoading)
  const allowed: Record<string, boolean> = {}
  if (isLoading) {
    for (const k of moduleKeys) allowed[k] = false
    return { allowed, isLoading: true }
  }

  const opens = mine?.modules ?? []
  const leads = !!mine && (mine.is_admin || mine.departments.some((d) => d.role === 'head' || d.role === 'checks'))
  for (const k of moduleKeys) {
    if (k === LEADS) { allowed[k] = leads; continue }
    const entitlementKey = MODULE_ENTITLEMENT_KEY[k]
    const entitled       = !entitlementKey || (myInstitution?.modules ?? []).includes(entitlementKey)
    allowed[k] = (opens.includes('*') || opens.includes(k)) && entitled
  }
  return { allowed, isLoading: false }
}
