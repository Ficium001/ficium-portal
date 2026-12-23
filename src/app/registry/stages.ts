/**
 * The menu groups, in the order a deal moves through them: the same shape as a core banking
 * origination flow. Labels are the group names bank staff see. Configuration is not here: Setup
 * follows these groups in the menu (nav.ts). A stage with no contributing module doesn't render,
 * so a future module (e.g. loan servicing) appears by declaring its stage.
 */
import type { Stage } from './types'

export const STAGES: { id: Stage; label: string }[] = [
  { id: 'home',          label: '' },
  { id: 'origination',   label: 'Marketplace' },
  { id: 'authorisation', label: 'Approvals' },
  { id: 'fulfilment',    label: 'Deals' },
  { id: 'servicing',     label: 'Servicing' },
  { id: 'reporting',     label: 'Insights' },
]
