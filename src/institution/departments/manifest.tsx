/** Departments — configuration. Who works on the steps of a deal, and who checks them. An add-on Ficium switches on per bank. */
import { lazy } from 'react'
import type { ModuleManifest } from '@/app/registry/types'

const Departments = lazy(() => import('./Departments'))

export const departmentsModule: ModuleManifest = {
  id: 'departments',
  stage: 'configuration',
  setupSections: [{ key: 'departments', label: 'Departments', moduleKey: 'inst:departments', order: 51.5, group: 'people', iconKey: 'Users', element: <Departments />,
    about: 'Who works on the steps of a deal, who checks them, and who gives out the work.', words: 'department sales credit risk legal documentation operations assign reassign checker head owner' }],
}
