/**
 * Platform pages that host contributions from feature modules.
 *   /inbox — one page per approval queue        (inboxQueues)
 *   /setup — one page per configuration section (setupSections), and an overview of them
 * Their addresses are used in notification emails and by portal-api: never change them.
 * The deal page is the third host (dealTabs) and belongs to the deals module.
 */
import { lazy } from 'react'
import type { ModuleManifest } from './types'

const InstitutionInbox = lazy(() => import('@/institution/inbox/pages/InstitutionInbox'))
const InstitutionSetup = lazy(() => import('@/institution/setup/pages/InstitutionSetup'))

export const inboxHub: ModuleManifest = {
  id: 'inbox',
  stage: 'authorisation',
  routes: [{ path: '/inbox', element: <InstitutionInbox /> }],
}

export const setupHub: ModuleManifest = {
  id: 'setup',
  stage: 'configuration',
  routes: [{ path: '/setup', element: <InstitutionSetup /> }],
}
