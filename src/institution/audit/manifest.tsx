/** Audit log — configuration. Who did what, when. */
import { lazy } from 'react'
import type { ModuleManifest } from '@/app/registry/types'

const InstitutionAudit = lazy(() => import('./pages/InstitutionAudit'))

export const auditModule: ModuleManifest = {
  id: 'audit',
  stage: 'configuration',
  setupSections: [{ key: 'audit', label: 'Audit log', moduleKey: 'inst:audit', order: 60, group: 'records', iconKey: 'ScrollText', element: <InstitutionAudit />,
    about: 'Everything that happened in your bank’s portal, and who did it.', words: 'history logins export csv report' }],
}
