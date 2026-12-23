import { useBadge } from '@/app/registry/useBadges'
/**
 * Internal authorisation — four-eyes on users, keys, webhooks and settings,
 * plus Setup › Controls: which actions need a second person.
 */
import { lazy } from 'react'
import type { ModuleManifest } from '@/app/registry/types'

const InstitutionDualControl = lazy(() => import('./pages/InstitutionDualControl'))
const ControlsSetup = lazy(() =>
  import('./components/ControlsSetup').then((m) => ({ default: m.ControlsSetup })))

function usePendingInternal(enabled: boolean): number {
  return useBadge('pending_internal', enabled)
}

export const dualControlModule: ModuleManifest = {
  id: 'dual-control',
  stage: 'authorisation',
  inboxQueues: [{
    key: 'internal', label: 'Team and setup', moduleKey: 'inst:dual_control', order: 30, iconKey: 'UserCheck',
    about: 'Changes to people, keys, webhooks and settings waiting for a second person.', words: 'dual control four eyes authorise approve',
    element: <InstitutionDualControl />, useCount: usePendingInternal,
  }],
  setupSections: [{
    key: 'controls', label: 'Four-eyes controls', moduleKey: 'inst:settings', order: 37, group: 'rules', iconKey: 'ShieldCheck',
    about: 'Which actions need a second person to approve them.', words: 'dual control maker checker switch',
    element: <ControlsSetup />,
  }],
}
