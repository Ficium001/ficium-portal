/**
 * The module registry: every installed module, the routes the router needs and the
 * permission keys in use. The menu is built in nav.ts. See types.ts for the model.
 */
import { FEATURE_MODULES } from './features'
import { inboxHub, setupHub } from './platform'
import type { ModuleManifest, RouteContribution } from './types'

export const MODULES: readonly ModuleManifest[] = [...FEATURE_MODULES, inboxHub, setupHub]

export const ROUTES: readonly RouteContribution[] = MODULES.flatMap((m) => m.routes ?? [])

/** Every permission key some module uses — anything else would be orphaned. */
export const USED_MODULE_KEYS: ReadonlySet<string> = new Set(
  MODULES.flatMap((m) => [
    ...(m.routes ?? []).flatMap((r) => (r.moduleKey ? [r.moduleKey] : [])),
    ...(m.nav ?? []).flatMap((n) => n.moduleKeys),
    ...(m.dealTabs ?? []).map((t) => t.moduleKey),
    ...(m.dealSteps ?? []).map((t) => t.moduleKey),
    ...(m.inboxQueues ?? []).map((q) => q.moduleKey),
    ...(m.setupSections ?? []).map((s) => s.moduleKey),
    ...(m.productPanels ?? []).map((p) => p.moduleKey),
  ]),
)
