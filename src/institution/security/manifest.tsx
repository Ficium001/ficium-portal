/** Security — the bank's own sign-in rules (ADR 0009): Setup › Security. */
import { lazy } from 'react'
import type { ModuleManifest } from '@/app/registry/types'

const SecuritySettings = lazy(() => import('./pages/SecuritySettings'))

export const securityModule: ModuleManifest = {
  id: 'security',
  stage: 'configuration',
  setupSections: [{ key: 'security', label: 'Security', moduleKey: 'inst:settings', order: 15, element: <SecuritySettings /> }],
}
