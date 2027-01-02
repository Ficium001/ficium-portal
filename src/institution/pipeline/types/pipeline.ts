/**
 * institution/pipeline/types/pipeline.ts
 * All TypeScript types for the pipeline module.
 *
 * Run-time types  → marketplace.loan_pipeline + marketplace.pipeline_stage_instance
 * Config-time types → institution.pipeline_template + institution.pipeline_stage_def
 */

import type { Seen } from "@/institution/client-tiers/lib/tiers";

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

/** Who has a step, and what the reader may do with it. Without a department anyone who works on deals does it. */
export interface StepWork {
  department_key: string | null; department: string | null; owner_id: string | null; owner: string | null; mine: boolean
  can_take: boolean; can_give: boolean; can_put_back: boolean; /** To another department that the workflow lets do it. */ can_move: boolean; can_do: boolean
  /** May sign it off now. worked: they did the work, so they can't. */
  checker: boolean; worked: boolean; can_send_back: boolean
}
/** What a step waits for outside its owner's hands: papers from the client, or a colleague's answer. */
export interface Waiting {
  client?: { since: string; papers: string[]; /** The deadline stops meanwhile. */ paused: boolean; reminded_at?: string; reminders: number };
  question?: { id: string; who: string; since: string };
}
export interface StepEvent {
  stage_id: string; stage: string; department: string | null; owner: string | null; by: string | null; reason: string | null; at: string
  what: "started" | "given" | "taken" | "put_back" | "moved" | "handed_over" | "submitted" | "refused" | "done" | "sent_back" | "reopened" | "skipped" | "late" | "with_client" | "from_client" | "reminded"
}
/** Who in its department can be given a step, and the other departments that the workflow lets do it. */
export interface StagePeople { people: { id: string; name: string; has_it: boolean; away: boolean; can: boolean; waiting: number }[]; departments: { key: string; name: string }[] }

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
  /** Starts together with the stage before it. */
  alongside:              boolean;
  /** This deal doesn't need it: the conditions that are not met. Null: it is needed. */
  left_out:               Seen[] | null;
  department:             string | null;
  work:                   StepWork;
  waiting:                Waiting | null;
  submitted_by:           string | null;
  submitted_at:           string | null;
  approved_by:            string | null;
  approved_at:            string | null;
  started_at:             string | null;
  completed_at:           string | null;
  updated_at:             string;
}

export interface OpenStage {
  id: string; label: string; status: StageStatus; due_at: string | null; late: boolean
  department_key: string | null; department: string | null; owner: string | null; for_me: boolean; waiting: Waiting | null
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
  /** Every stage under way, with whom, and whether it waits for the reader. */
  open_stages:               OpenStage[];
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
  /** The others on a joint request. Null or empty: one person. */
  co_applicants?: { role: "co_applicant" | "guarantor"; full_name: string; email?: string | null; phone?: string | null; address?: string | null }[] | null;
  started_at:       string;
  completed_at:     string | null;
  /** Why the deal was declined or withdrawn (set with status). */
  closed_reason:    string | null;
  closed_at:        string | null;
  stages:           StageInstance[];
  /** What happened to each stage, newest first. */
  history:          StepEvent[];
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
  /** The deal went back before it, so it no longer counts. */
  superseded_at:        string | null;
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
