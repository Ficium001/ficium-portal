/** Deals — fulfilment: accepted bids moving through processing to completion. */
import { lazy } from 'react'
import type { ModuleManifest } from '@/app/registry/types'
import { DealOverview } from './components/DealOverview'
import { DealDocumentsTab } from '@/institution/checklist/components/DealDocumentsTab'
import { useDealDocuments } from '@/institution/checklist/hooks/useChecklist'
import { isDone } from '@/institution/checklist/types'
import { needed } from './lib/steps'
import type { PipelineDetail } from './types/pipeline'

const InstitutionPipelines = lazy(() => import('./pages/InstitutionPipelines').then((m) => ({ default: m.InstitutionPipelines })))
const WorkflowsSetup       = lazy(() => import('@/institution/settings/pages/WorkflowsSetup'))
const PipelineDetail       = lazy(() => import('./pages/PipelineDetail').then((m) => ({ default: m.PipelineDetail })))

export const dealsModule: ModuleManifest = {
  id: 'deals',
  stage: 'fulfilment',
  routes: [
    { path: '/deals',     moduleKey: 'inst:pipeline', element: <InstitutionPipelines /> },
    { path: '/deals/:id', moduleKey: 'inst:pipeline', element: <PipelineDetail /> },
  ],
  nav: [{ label: 'All deals', path: '/deals', iconKey: 'Handshake', moduleKeys: ['inst:pipeline'], order: 10,
    about: 'Accepted offers, from processing to signature and booking.', words: 'pipeline documents signature booking disbursement' }],
  setupSections: [{
    key: 'workflows', label: 'Workflows', moduleKey: 'inst:pipeline', order: 30, group: 'rules', iconKey: 'GitBranch',
    about: 'Where new requests go, the stages each product’s deals go through, and who does them.', words: 'deal pipeline stages checklist sla routing rules departments assign',
    element: <WorkflowsSetup />,
  }],
  dealTabs: [{
    key: 'overview', label: 'Overview', moduleKey: 'inst:pipeline', order: 10,
    render: (deal) => <DealOverview deal={deal} />,
    Badge: ({ deal }) => {
      const steps = needed(deal.stages)
      return <>{steps.filter((s) => s.status === 'completed').length}/{steps.length}</>
    },
  }, {
    key: 'documents', label: 'Documents', moduleKey: 'inst:pipeline', order: 20,
    render: (deal) => <DealDocumentsTab deal={deal} />,
    Badge: DocumentsBadge,
  }],
}

function DocumentsBadge({ deal }: { deal: PipelineDetail }) {
  const { data } = useDealDocuments(deal.id)
  const open = (data ?? []).filter((d) => d.mandatory && !isDone(d.status)).length
  return open > 0 ? <>{open} to do</> : null
}
