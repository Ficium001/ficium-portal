/** Autobid — shapes returned by ficium-portal-api /v1/autobid. */
import type { Fee } from '@/institution/lib/fees'

export type DecisionMode = 'rules' | 'external' | 'rules_then_external'
export type ApprovalMode = 'queue_for_approval' | 'pre_approved'
type FailureMode  = 'skip' | 'use_rule'
type FieldKind    = 'num' | 'str' | 'bool' | 'tier'
export type Op           = 'eq' | 'in' | 'between' | 'lte' | 'gte'

interface AutobidConfig {
  enabled:              boolean
  decision_mode:        DecisionMode
  approval_mode:        ApprovalMode
  engine_url:           string | null
  engine_timeout_ms:    number
  engine_failure_mode:  FailureMode
  max_bids_per_day:     number
  max_amount_per_day:   number
  product_codes:        string[] | null
  engine_secret_set_at: string | null
  version:              number
  updated_at:           string | null
}

export type ConfigFields = Pick<AutobidConfig,
  'enabled' | 'decision_mode' | 'approval_mode' | 'engine_url' | 'engine_timeout_ms'
  | 'engine_failure_mode' | 'max_bids_per_day' | 'max_amount_per_day' | 'product_codes'>

interface PendingChange {
  id:               string
  proposed:         ConfigFields
  before:           ConfigFields
  reason:           string
  proposed_by_name: string | null
  created_at:       string
  expires_at:       string
  mine:             boolean
  can_approve:      boolean
}

export interface Vocabulary {
  fields:     { field: string; kind: FieldKind; ops: Op[] }[]
  products:   string[]
  /** The tiers this bank uses: its own if it set them (Setup › Client tiers), otherwise Ficium's A to D. */
  risk_tiers: string[]
  tier_names?: Record<string, string>
  /** The departments new requests can go to, by key, when the bank sends them by rules. */
  departments?: Record<string, string>
  /** Where the bank's own net worth ranges start: the only amounts a rule can compare net worth with. */
  net_worth_limits?: number[]
  grid?:       { max_bands: number; max_term_months: number }
  margin_pct?: { min: number; max: number }
  /** When interest can be paid, and the products whose clients are asked. */
  interest_payments?: string[]
  interest_products?: string[]
  /** Catalogue product id for each product name ("mortgage" -> the Home Loan product). */
  product_ids?: Record<string, string>
}

export interface AutobidOverview {
  config:            AutobidConfig
  pending_change:    PendingChange | null
  active_rules:      number
  /** What an offer must state in the bank's country. */
  market?:           { late_charges_required: boolean; reference_required: boolean }
  me:                { member_id: string; may_approve: boolean; is_admin: boolean }
  vocabulary:        Vocabulary
  decision_contract: string
}

export type Leaf = { field: string; op: Op; value: unknown }
export type Predicate = Leaf | { all: Predicate[] } | { any: Predicate[] } | { not: Predicate }

/**
 * A rate card: one row per client tier (or one ANY row that ignores the tier), one row per
 * amount band, one value per term band. Bands are lower bounds and start at 0.
 * null = don't bid in that cell; a tier not listed = don't bid for that tier.
 */
export interface RateGrid {
  amount_bands: number[]
  term_bands:   number[]
  rates:        Record<string, (number | null)[][]>
}

export interface RuleAction {
  /** % a year; or, with `reference`, the margin in percentage points. Optional with a grid. */
  rate_pct?:       number
  rate_by_tier?:   Record<string, number>
  grid?:           RateGrid
  /** Price as the bank's current reference rate (Setup › Products) plus each value as a margin. */
  reference?:      { code: string }
  /** Deposits: points added to the rate for when interest is paid. One left out: no bid. */
  interest_adjust?: Record<string, number>
  rate_type:       'fixed' | 'variable'
  /** qualified: the most the client qualifies for under the bank's limits, at most the amount asked. */
  amount:          { mode: 'requested' | 'fixed' | 'pct_of_requested' | 'qualified'; value?: number }
  term:            { mode: 'requested' | 'fixed'; value?: number }
  rate_valid_days: number
  conditions?:     string
  /** What the bank charges besides the rate. The client sees them and they count in the APR. */
  fees?:           Fee[]
  /** What late payment costs. Some countries require it. */
  late_charges?:   string
}

export interface RuleGuardrails {
  max_bids_per_day:   number
  max_amount_per_day: number
  expires_at?:        string
}

type RuleStatus = 'draft' | 'pending_approval' | 'active' | 'paused' | 'rejected' | 'retired'

export interface RuleSummary {
  id:                 string
  name:               string
  description:        string | null
  /** About the latest version. `bidding` and `live_version_no` are about the approved one. */
  status:             RuleStatus
  priority:           number
  current_version_no: number | null
  live_version_no:    number | null
  bidding:            boolean
  paused:             boolean
  submitted_by_name:  string | null
  approved_by_name:   string | null
  approved_at:        string | null
  action:             RuleAction | null
  guardrails:         RuleGuardrails | null
  /** Products the rule bids on (autobid names, e.g. "mortgage") and their catalogue ids. */
  products:           string[]
  product_ids:        string[]
  mine:               boolean
}

export interface RuleVersion {
  id: string; version_no: number; predicate: Predicate; action: RuleAction; guardrails: RuleGuardrails
  submitted_at: string | null; approved_at: string | null; rejection_note: string | null
  submitted_by_name: string | null; approved_by_name: string | null
}

export interface RuleDetail {
  rule: { id: string; name: string; description: string | null; status: RuleStatus; priority: number; paused: boolean }
  current_version: RuleVersion | null
  /** The version that bids, when it is another one: what a change replaces. */
  approved_version?: RuleVersion | null
  mine:        boolean
  can_approve: boolean
}

export interface RuleInput {
  name:        string
  description: string | null
  priority:    number
  predicate:   Predicate
  action:      RuleAction
  guardrails:  RuleGuardrails
}

interface PricedBid {
  rate_pct: number; rate_type: string; amount: number; term_months: number
  rate_valid_days: number; conditions: string | null
}

/** Why an auto-bid got its rate: the grid cell or tier, and the reference + margin. */
export interface PricingTrace {
  source?: 'grid' | 'tier' | 'base'
  tier?: string
  amount_band?: string
  term_band?: string
  reference_code?: string
  reference_rate_pct?: number
  margin_pct?: number
  rate_pct?: number
  interest_payment?: string
  interest_adjust_pct?: number
}

export interface PreviewResult {
  days:             number
  requests_checked: number
  /** Matched the conditions (older APIs leave it out). */
  matched?:         number
  would_bid:        number
  declined_by_grid?: number
  total_amount:     number
  sample: { request_id: string; product: string; amount: number; term_months: number
            risk_tier: string | null; tier_name?: string | null; bid: PricedBid | null
            pricing?: PricingTrace | null; reason?: string | null
            /** The client's own figures for this offer. */
            quote?: { apr?: number; apr_label?: string; monthly_total?: number } | null }[]
}

export interface RuleTemplate {
  name:        string
  description: string
  priority:    number
  predicate:   Predicate
  action:      RuleAction
  guardrails:  RuleGuardrails
}

export interface ReferenceRate {
  code:           string
  label:          string
  rate_pct:       number
  is_active:      boolean
  effective_from: string
  rules_using:    number
}

export type Outcome =
  | 'bid_placed' | 'queued_for_approval' | 'declined_by_engine' | 'declined_by_rule' | 'no_match'
  | 'suppressed_guardrail' | 'suppressed_exposure' | 'skipped_compliance'
  | 'skipped_product' | 'engine_unavailable' | 'error'

export interface Execution {
  id:              number
  rule_id:         string | null
  rule_name:       string | null
  loan_request_id: string
  outcome:         Outcome
  bid_id:          string | null
  detail:          Record<string, unknown> & {
    amount?: number; rate_pct?: number; term_months?: number; reason?: string
    pricing?: PricingTrace
    engine?: { reference?: string | null; latency_ms?: number | null; reason?: string | null }
  }
  occurred_at:     string
}

export interface Summary {
  today:              Partial<Record<Outcome, number>>
  bids_today:         number
  amount_today:       number
  max_bids_per_day:   number
  max_amount_per_day: number
  enabled:            boolean
}

export interface EngineTestResult {
  answer: {
    decision: 'bid' | 'decline' | 'unavailable'
    rate_pct: number | null; amount: number | null; term_months: number | null
    reference: string | null; reason: string | null; status_code: number | null; latency_ms: number | null
  }
}

export interface ConfigChangeHistory {
  id: string; proposed: ConfigFields; before: ConfigFields; reason: string
  status: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'expired'
  created_at: string; decided_at: string | null; decision_note: string | null
  proposed_by_name: string | null; decided_by_name: string | null
}
