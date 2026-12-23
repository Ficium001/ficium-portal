/**
 * The menu groups. Approvals come first because they wait on a person; the rest
 * follow the order a deal moves through them — the same shape
 * as a core banking origination flow. Labels are what bank staff see as menu
 * group names. Configuration is not here: Setup has a menu of its own (nav.ts). A stage with no contributing module simply doesn't render,
 * so a future module (e.g. loan servicing) appears by declaring its stage.
 */
import type { Stage } from './types'

export const STAGES: { id: Stage; label: string }[] = [
  { id: 'home',          label: '' },
  { id: 'authorisation', label: 'Approvals' },
  { id: 'origination',   label: 'Marketplace' },
  { id: 'fulfilment',    label: 'Deals' },
  { id: 'servicing',     label: 'Servicing' },
  { id: 'reporting',     label: 'Insights' },
]
