/**
 * Module registry — contribution types.
 *
 * The portal follows a core banking lifecycle (origination → authorisation →
 * fulfilment → servicing → reporting → configuration). Each feature declares
 * what it adds to that lifecycle in ONE manifest; the shell, router, Inbox,
 * Setup and deal page all read the registry instead of hardcoding
 * features. Adding a module = write a manifest + list it in registry/index.ts.
 *
 * Permissions are separate on purpose: module keys are a contract with the
 * database (catalog.module / user_groups.module_permissions) and live in
 * shared/lib/modules.ts. A manifest only references keys; the registry test
 * fails if it references one the catalogue doesn't define.
 */
import type { ComponentType, ReactNode } from 'react'
import type { PipelineDetail } from '@/institution/pipeline/types/pipeline'
import type { Product } from '@/institution/types/institution'

/** Lifecycle stages, in order. Drives the menu groups. */
export type Stage =
  | 'home'
  | 'origination'
  | 'authorisation'
  | 'fulfilment'
  | 'servicing'
  | 'reporting'
  | 'configuration'

/** A page. Wrapped in RequireModule when moduleKey is set. */
export interface RouteContribution {
  path:       string
  moduleKey?: string
  element:    ReactNode
}

/** What the menu, the page finder and the Setup overview say about a page. */
interface PageWords {
  label:   string
  /** One line: what the page is for. */
  about:   string
  iconKey: string
  /** Other words people may look for it by. */
  words?:  string
  /** Only for banks that run this way (Institution.deployment_model). */
  only?:   'on_prem'
}

/** A menu item. Shown if the user holds ANY of moduleKeys. */
export interface NavContribution extends PageWords {
  path:       string
  moduleKeys: string[]
  order:      number
  /** Count shown as a badge; called with whether the user can see the item. */
  useBadge?:  (enabled: boolean) => number
}

/** A tab on the deal page (/deals/:id). */
export interface DealTabContribution {
  key:       string
  label:     string
  moduleKey: string
  order:     number
  render:    (deal: PipelineDetail) => ReactNode
  /** Optional status next to the label, e.g. "2 waiting". */
  Badge?:    ComponentType<{ deal: PipelineDetail }>
}

export type StepState = 'done' | 'current' | 'todo'

/**
 * A step in a deal's lifecycle strip (accepted → processing → documents →
 * signature → complete). A future module (e.g. disbursement) adds its step
 * here and it appears on every deal.
 */
export interface DealStepContribution {
  key:       string
  label:     string
  moduleKey: string
  order:     number
  /** Deal tab this step opens when clicked, if any. */
  tab?:      string
  /** Where the deal is at this step. Called with whether the user may see it. */
  useStep:   (deal: PipelineDetail, enabled: boolean) => { state: StepState; detail?: string }
}

/** An approval queue: its own page under Approvals (/inbox?section=<key>). */
export interface InboxQueueContribution extends PageWords {
  key:       string
  moduleKey: string
  order:     number
  element:   ReactNode
  /** Items pending in this queue. Called with whether the user may see it. */
  useCount:  (enabled: boolean) => number
}

/** The groups of the Setup menu, in order. */
export type SetupGroup = 'offers' | 'rules' | 'people' | 'bank' | 'developers' | 'records'

/** A page of Setup (/setup?section=<key>). */
export interface SetupSectionContribution extends PageWords {
  key:       string
  moduleKey: string
  order:     number
  group:     SetupGroup
  element:   ReactNode
  /** More pages of the same section, each with its own menu entry (/setup?section=<key>&tab=<tab>). */
  pages?:    (PageWords & { tab: string; group: SetupGroup })[]
}

/** A panel on each product's card (Products page), e.g. the autobid rules for that product. */
export interface ProductPanelContribution {
  key:       string
  moduleKey: string
  order:     number
  render:    (product: Product) => ReactNode
}

export interface ModuleManifest {
  /** Stable id, e.g. 'marketplace'. */
  id:             string
  stage:          Stage
  routes?:        RouteContribution[]
  nav?:           NavContribution[]
  dealTabs?:      DealTabContribution[]
  dealSteps?:     DealStepContribution[]
  inboxQueues?:   InboxQueueContribution[]
  setupSections?: SetupSectionContribution[]
  productPanels?: ProductPanelContribution[]
}
