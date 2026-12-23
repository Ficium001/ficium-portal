import { useBadge } from '@/app/registry/useBadges'
/** Credit authorisation — approval-chain stages (committees, delegated authority). */
import { lazy } from 'react'
import type { ModuleManifest } from '@/app/registry/types'

const ApprovalChainsInbox = lazy(() => import('./pages/ApprovalChainsInbox'))
const CreditApprovalSetup = lazy(() => import('./pages/CreditApprovalSetup'))

function useAwaitingMyVote(enabled: boolean): number {
  return useBadge('awaiting_my_vote', enabled)
}

export const approvalChainsModule: ModuleManifest = {
  id: 'approval-chains',
  stage: 'authorisation',
  inboxQueues: [{
    key: 'credit', label: 'Credit decisions', moduleKey: 'inst:approvals', order: 20, iconKey: 'Scale',
    about: 'Facilities and offers your credit rules send to you or your committee.', words: 'committee vote chain credit approval',
    element: <ApprovalChainsInbox />, useCount: useAwaitingMyVote,
  }],
  setupSections: [{
    key: 'credit-approval', label: 'Credit approval', moduleKey: 'inst:approvals', order: 35, group: 'rules', iconKey: 'Scale',
    about: 'Who decides what: committees, approval steps, routing by amount, and cover for absences.', words: 'committees routing delegation authority limits chains',
    element: <CreditApprovalSetup />,
  }],
}
