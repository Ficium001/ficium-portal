import { useBadge } from '@/app/registry/useBadges'
/** Marketplace — origination: requests open for bids, and the conversations with their clients. */
import { lazy } from 'react'
import type { ModuleManifest } from '@/app/registry/types'
import type { PipelineDetail } from '@/institution/pipeline/types/pipeline'
import RequestChat from '@/shared/components/RequestChat'
import { useRequestChat } from './hooks/useRequestChat'

const InstitutionMarketplace = lazy(() => import('./pages/InstitutionMarketplace'))
const InstitutionMessages    = lazy(() => import('./pages/InstitutionMessages'))

function useOpenRequests(enabled: boolean): number {
  return useBadge('open_requests', enabled)
}

function useClientsWaiting(enabled: boolean): number {
  return useBadge('client_messages', enabled)
}

function ClientWaiting({ deal }: { deal: PipelineDetail }) {
  const { data } = useRequestChat(deal.request_id)
  return data?.can_send && data.messages.at(-1)?.sender_type === 'client' ? <>Waiting</> : null
}

export const marketplaceModule: ModuleManifest = {
  id: 'marketplace',
  stage: 'origination',
  routes: [
    { path: '/marketplace', moduleKey: 'inst:marketplace', element: <InstitutionMarketplace /> },
    { path: '/messages', moduleKey: 'inst:marketplace', element: <InstitutionMessages /> },
    { path: '/messages/:requestId', moduleKey: 'inst:marketplace', element: <InstitutionMessages /> },
  ],
  nav: [
    { label: 'Marketplace', path: '/marketplace', iconKey: 'Store', moduleKeys: ['inst:marketplace'], order: 10 },
    { label: 'Messages', path: '/messages', iconKey: 'MessageSquare', moduleKeys: ['inst:marketplace'], order: 30, useBadge: useClientsWaiting },
  ],
  flowSteps: [{
    key: 'requests', label: 'Open requests', path: '/marketplace',
    moduleKeys: ['inst:marketplace'], order: 10, useCount: useOpenRequests,
  }],
  dealTabs: [{
    key: 'messages', label: 'Messages', moduleKey: 'inst:marketplace', order: 40,
    render: (deal) => (
      <div className="bg-white border border-line rounded-card shadow-card h-[560px] flex flex-col overflow-hidden">
        <RequestChat requestId={deal.request_id} />
      </div>
    ),
    Badge: ClientWaiting,
  }],
}
