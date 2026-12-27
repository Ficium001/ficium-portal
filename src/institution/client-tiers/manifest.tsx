/** Client tiers — configuration. How this bank sorts clients; offers, approvals and reports read it. */
import { lazy } from 'react'
import type { ModuleManifest } from '@/app/registry/types'

const ClientTiers = lazy(() => import('./pages/ClientTiers'))

export const clientTiersModule: ModuleManifest = {
  id: 'client-tiers',
  stage: 'configuration',
  setupSections: [{ key: 'client-tiers', label: 'Client tiers', moduleKey: 'inst:products', order: 21, group: 'offers', iconKey: 'Layers', element: <ClientTiers />,
    about: 'Your own tiers, and which clients belong in each.', words: 'risk tier bucket segment grade classification score prime' }],
}
