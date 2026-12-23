/** Bids — origination: pricing requests, approvals in progress, live offers, wins and losses. */
import { lazy } from 'react'
import type { ModuleManifest } from '@/app/registry/types'

const InstitutionBids = lazy(() => import('./pages/InstitutionBids'))
const BidDetail       = lazy(() => import('./pages/BidDetail'))
const PriceOffer      = lazy(() => import('./pages/PriceOffer'))

export const bidsModule: ModuleManifest = {
  id: 'bids',
  stage: 'origination',
  routes: [
    { path: '/bids', moduleKey: 'inst:bids', element: <InstitutionBids /> },
    { path: '/bids/new/:requestId', moduleKey: 'inst:marketplace', element: <PriceOffer key="new" /> },
    { path: '/bids/:bidId', moduleKey: 'inst:bids', element: <BidDetail /> },
    { path: '/bids/:bidId/improve', moduleKey: 'inst:marketplace', element: <PriceOffer key="improve" /> },
  ],
  nav: [{ label: 'Bids', path: '/bids', iconKey: 'FileText', moduleKeys: ['inst:bids'], order: 20,
    about: 'From pricing a request to winning or losing it.', words: 'offers price live won lost' }],
}
