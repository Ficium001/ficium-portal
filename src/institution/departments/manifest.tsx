/** People and departments — configuration: who works in the bank, what they open, what work they get and what they sign off.
    My team — every day: for whoever checks or leads in a department, and administrators. */
import { lazy } from 'react'
import type { ModuleManifest } from '@/app/registry/types'
import { LEADS } from '@/shared/lib/modules'

const PeopleAndDepartments = lazy(() => import('./pages/PeopleAndDepartments'))
const MyTeam = lazy(() => import('./pages/MyTeam'))

export const departmentsModule: ModuleManifest = {
  id: 'departments',
  stage: 'configuration',
  setupSections: [{ key: 'team', label: 'People and departments', moduleKey: 'inst:team', order: 50, group: 'people', iconKey: 'Users', element: <PeopleAndDepartments />,
    about: 'Who works in your bank, what they open, what work they get and what they sign off.',
    words: 'users members team roles groups sections permissions access invite password department retail corporate private credit risk legal operations checker head assign' }],
}

export const myTeamModule: ModuleManifest = {
  id: 'my-team',
  stage: 'home',
  routes: [{ path: '/my-team', moduleKey: LEADS, element: <MyTeam /> }],
  nav: [{ label: 'My team', path: '/my-team', iconKey: 'Users', moduleKeys: [LEADS], order: 10,
    about: 'Who has what in your departments, who is away, and how each one does.', words: 'people workload hand over reassign away holiday results late department head' }],
}
