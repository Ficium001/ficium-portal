/**
 * Autobid — automatic bidding, run each bank's own way: Ficium-hosted rules, the bank's
 * own decision engine (signed HTTPS, open-banking style), or rules then engine; each
 * auto-bid either approved by a person or sent at once. Four eyes on every rule and
 * every setting; stopping is instant. Licensed per bank (AUTOBID).
 */
import { lazy } from 'react'
import type { ModuleManifest } from '@/app/registry/types'
import { useAutobidPendingCount } from './hooks/useAutobid'
import { AutobidInbox } from './components/AutobidInbox'
import { ProductRulesPanel } from './components/ProductRulesPanel'

const AutobidPage = lazy(() => import('./pages/AutobidPage'))

export const autobidModule: ModuleManifest = {
  id: 'autobid',
  stage: 'origination',
  routes: [{ path: '/autobid', moduleKey: 'inst:autobid', element: <AutobidPage /> }],
  nav: [{ label: 'Autobid', path: '/autobid', iconKey: 'Zap', moduleKeys: ['inst:autobid'], order: 30,
    about: 'Bid automatically, with your rules or your own decision engine.', words: 'automatic rules engine limits' }],
  inboxQueues: [{
    key: 'autobid', label: 'Autobid changes', moduleKey: 'inst:autobid', order: 40, iconKey: 'Zap',
    about: 'Autobid rules and settings waiting for a second person.', words: 'approve rules',
    element: <AutobidInbox />, useCount: useAutobidPendingCount,
  }],
  productPanels: [{
    key: 'autobid-rules', moduleKey: 'inst:autobid', order: 10,
    render: (product) => <ProductRulesPanel product={product} />,
  }],
}
