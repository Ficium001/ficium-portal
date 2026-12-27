/** Sections — configuration. Who inside the bank gets which request. An add-on Ficium switches on per bank. */
import { lazy } from 'react'
import type { ModuleManifest } from '@/app/registry/types'

const Sections = lazy(() => import('./pages/Sections'))

export const sectionsModule: ModuleManifest = {
  id: 'sections',
  stage: 'configuration',
  setupSections: [{ key: 'sections', label: 'Sections', moduleKey: 'inst:sections', order: 51, group: 'people', iconKey: 'GitBranch', element: <Sections />,
    about: 'Send each request to the right section and person.', words: 'routing segment retail corporate private wealth high net worth relationship manager rm cluster department assign' }],
}
