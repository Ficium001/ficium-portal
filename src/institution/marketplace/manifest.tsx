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
    { label: 'Requests', path: '/marketplace', iconKey: 'Store', moduleKeys: ['inst:marketplace'], order: 10, useBadge: useOpenRequests,
      about: 'What clients are asking for now, and what the market is pricing.', words: 'marketplace open requests borrowers market rates' },
    { label: 'Messages', path: '/messages', iconKey: 'MessageSquare', moduleKeys: ['inst:marketplace'], order: 40, useBadge: useClientsWaiting,
      about: 'Every conversation with a client, the ones waiting for an answer first.', words: 'chat questions clients' },
  ],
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
