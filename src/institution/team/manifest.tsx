/** Team — configuration. Users and their groups (roles). */
import { lazy } from 'react'
import type { ModuleManifest } from '@/app/registry/types'

const InstitutionUsers = lazy(() => import('./pages/InstitutionUsers'))

export const teamModule: ModuleManifest = {
  id: 'team',
  stage: 'configuration',
  setupSections: [{ key: 'team', label: 'Team and groups', moduleKey: 'inst:team', order: 50, group: 'people', iconKey: 'Users', element: <InstitutionUsers />,
    about: 'Who can use the portal, and what each group may open.', words: 'users members roles permissions access invite password' }],
}
