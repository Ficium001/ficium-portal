/** Tasks — things to do on deals, given to a colleague by name. Shown on the deal, its documents and here. */
import { lazy } from 'react'
import type { ModuleManifest } from '@/app/registry/types'
import { useBadge } from '@/app/registry/useBadges'

const MyTasks = lazy(() => import('./pages/MyTasks'))

export const tasksModule: ModuleManifest = {
  id: 'tasks',
  stage: 'fulfilment',
  routes: [{ path: '/tasks', moduleKey: 'inst:pipeline', element: <MyTasks /> }],
  nav: [{ label: 'My tasks', path: '/tasks', iconKey: 'ListTodo', moduleKeys: ['inst:pipeline'], order: 20, useBadge: (on) => useBadge('my_tasks', on) + useBadge('my_steps', on),
    about: 'The steps of deals that wait for you, and what colleagues asked you to do.', words: 'actions to do assigned tagged assign follow up' }],
}
