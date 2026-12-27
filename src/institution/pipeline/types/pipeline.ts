/**
 * institution/pipeline/types/pipeline.ts
 * All TypeScript types for the pipeline module.
 * Self-contained — no imports from other institution modules.
 *
 * Run-time types  → marketplace.loan_pipeline + marketplace.pipeline_stage_instance
 * Config-time types → institution.pipeline_template + institution.pipeline_stage_def
 */

// ── Run-time ──────────────────────────────────────────────────────────────────

export type StageKey =
  | "credit_docs"
  | "offer_letter"
  | "legal_review"
  | "board_approval"
  | "disbursement"
  | "custom";

export type StageStatus =
  | "pending"
  | "active"
  | "awaiting_approval"
  | "completed"
  | "skipped"
  | "blocked";

export type PipelineStatus = "active" | "completed" | "withdrawn" | "declined";

export interface StageInstance {
  id:                     string;
  pipeline_id:            string;
  position:               number;
  status:                 StageStatus;
  stage_key:              StageKey;
  label:                  string;
  description:            string;
  borrower_label:         string;
  borrower_visible:       boolean;
  requires_maker_checker: boolean;
  requires_documents:     boolean;
  /** Decided by credit approval (DoA rules / approval chain), not a checker click. */
  approval_route:         boolean;
  /** Who decides a credit stage: Ficium's approval engine, or the institution's own system. */
  decision_source:        DecisionSource;
  /** Mandatory checklist documents gating this stage, and how many are verified or waived. */
  documents_required:     number;
  documents_done:         number;
  approval_instance_id:   string | null;
  approval_status:        "in_progress" | "approved" | "rejected" | "expired" | "escalated" | "withdrawn" | null;
  rejection_reason:       string | null;
  sla_hours:              number;
  sla_due_at:             string | null;
  sla_breached:           boolean;
  notes:                  string | null;
  documents:              unknown[];
  submitted_by:           string | null;
  submitted_at:           string | null;
  approved_by:            string | null;
  approved_at:            string | null;
  started_at:             string | null;
  completed_at:           string | null;
  updated_at:             string;
}

export interface PipelineSummary {
  id:                        string;
  request_id:                string;
  status:                    PipelineStatus;
  consumer_ref:              string;
  product_label:             string;
  /** The request's currency. Null for a deal without one: the bank's own. */
  currency?:                 string | null;
  deal_amount:               number;
  deal_rate:                 number;
  deal_term_months:          number;
  current_stage_label:       string;
  current_stage_key:         StageKey;
  current_stage_status:      StageStatus;
  current_stage_instance_id: string;
  current_sla_due_at:        string | null;
  stages_completed:          number;
  stages_total:              number;
  sla_breached:              boolean;
  started_at:                string;
  /** Booked in the bank's core banking system (booking module). */
  booked?:                   boolean;
  /** The people with an open task on it, and whether the reader is one of them. */
  tasked?:                   string[];
  tasked_me?:                boolean;
}

export interface PipelineDetail {
  id:               string;
  request_id:       string;
  bid_id:           string;
  status:           PipelineStatus;
  currency?:        string | null;
  deal_amount:      number;
  deal_rate:        number;
  deal_term_months: number;
  product_label:    string;
  consumer_ref:     string;
  borrower_name:    string | null;
  borrower_email:   string | null;
  borrower_phone:   string | null;
  borrower_address: string | null;
  started_at:       string;
  completed_at:     string | null;
  /** Why the deal was declined or withdrawn (set with status). */
  closed_reason:    string | null;
  closed_at:        string | null;
  stages:           StageInstance[];
  /** Every credit decision on this deal, newest first, whichever system made it. */
  credit_decisions: CreditDecision[];
}

export type DecisionSource = "internal" | "external";

export type CreditOutcome =
  | "approved" | "approved_with_conditions" | "referred_back" | "declined";

export interface CreditDecision {
  id:                   string;
  outcome:              CreditOutcome;
  conditions:           string[];
  reason:               string | null;
  external_reference:   string | null;
  /** engine = Ficium approval engine; portal = recorded by an officer; api = the bank's system */
  source:               "engine" | "portal" | "api";
  decided_at:           string;
  created_at:           string;
  approval_instance_id: string | null;
  recorded_by_name:     string | null;
}

export interface CreditDecisionPayload {
  outcome:            CreditOutcome;
  external_reference: string;
  conditions?:        string[];
  reason?:            string;
  decided_at?:        string;
}

export interface AdvanceStageResult {
  status:          "advanced" | "awaiting_approval" | "completed";
  next_stage_id?:  string;
  pipeline_id?:    string;
  stage_id?:       string;
}
