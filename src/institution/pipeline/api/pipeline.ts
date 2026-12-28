/**
 * institution/pipeline/api/pipeline.ts
 * Raw API calls for deals. Workflow setup is in institution/workflows.
 */
import { portalApi } from "@/shared/lib/portalApi";
import type {
  PipelineSummary, PipelineDetail, AdvanceStageResult,
  CreditDecision, CreditDecisionPayload, StagePerson,
} from "@/institution/pipeline/types/pipeline";

// ── Run-time ──────────────────────────────────────────────────────────────────
export const fetchPipelines = (status = "active") =>
  portalApi.get<PipelineSummary[]>(`/pipelines?status=${status}`);

export const fetchPipeline = (id: string) =>
  portalApi.get<PipelineDetail>(`/pipelines/${id}`);

export const advanceStage = (pipelineId: string, stageId: string, notes?: string) =>
  portalApi.post<AdvanceStageResult>(
    `/pipelines/${pipelineId}/stages/${stageId}/advance`, { notes });

export const approveStage = (pipelineId: string, stageId: string, notes?: string) =>
  portalApi.post<AdvanceStageResult>(
    `/pipelines/${pipelineId}/stages/${stageId}/approve`, { notes });

/** Who in its department can be given a stage. */
export const fetchStagePeople = (pipelineId: string, stageId: string) =>
  portalApi.get<StagePerson[]>(`/pipelines/${pipelineId}/stages/${stageId}/people`);

export interface OwnerStep { what: "take" | "give" | "put_back"; member_id?: string; reason?: string }
export const setStageOwner = (pipelineId: string, stageId: string, step: OwnerStep) =>
  portalApi.post(`/pipelines/${pipelineId}/stages/${stageId}/owner`, step);

/** to null: back to who did this stage. Otherwise to an earlier one. */
export interface BackStep { to: string | null; reason: string; redo_all: boolean }
export const sendStageBack = (pipelineId: string, stageId: string, step: BackStep) =>
  portalApi.post<{ stage_id: string; again: number }>(`/pipelines/${pipelineId}/stages/${stageId}/send-back`, step);

/** A message to the client in the chat, naming the papers still to come. */
export const remindClient = (pipelineId: string, stageId: string) =>
  portalApi.post(`/pipelines/${pipelineId}/stages/${stageId}/remind`, {});

/** Decline (bank) or withdraw (borrower) a deal. Reason is mandatory. */
export const closeDeal = (
  pipelineId: string,
  outcome: "declined" | "withdrawn",
  reason: string,
) =>
  portalApi.post<{ pipeline_id: string; status: string; reason: string }>(
    `/pipelines/${pipelineId}/close`,
    { outcome, reason },
  );

/** Record a credit decision made in the institution's own credit system. */
export const recordCreditDecision = (pipelineId: string, payload: CreditDecisionPayload) =>
  portalApi.post<CreditDecision & { deal_status: string }>(
    `/pipelines/${pipelineId}/credit-decision`, payload);
