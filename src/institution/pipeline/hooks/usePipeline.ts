/**
 * institution/pipeline/hooks/usePipeline.ts
 * React Query hooks — deals.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  advanceStage, approveStage, closeDeal, recordCreditDecision, fetchPipeline, fetchPipelines, fetchStagePeople, remindClient, sendStageBack, setStageOwner,
  type BackStep, type OwnerStep,
} from "@/institution/pipeline/api/pipeline";
import type {
  PipelineStatus, CreditDecisionPayload,
} from "@/institution/pipeline/types/pipeline";

// ── Query keys ────────────────────────────────────────────────────────────────
export const PK = {
  all:       ["pipelines"]                                   as const,
  list:      (s: PipelineStatus | "active") =>
               ["pipelines", "list", s]                     as const,
  detail:    (id: string) => ["pipelines", id]              as const,
};

// ── Run-time ──────────────────────────────────────────────────────────────────
export function usePipelines(status: PipelineStatus | "active" = "active", options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: PK.list(status),
    enabled:  options?.enabled ?? true,
    queryFn:  () => fetchPipelines(status),
    staleTime: 30_000,
  });
}

export function usePipeline(id: string) {
  return useQuery({
    queryKey: PK.detail(id),
    queryFn:  () => fetchPipeline(id),
    enabled:  !!id,
    staleTime: 20_000,
  });
}

export function useAdvanceStage(pipelineId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ stageId, notes }: { stageId: string; notes?: string }) =>
      advanceStage(pipelineId, stageId, notes),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: PK.detail(pipelineId) });
      qc.invalidateQueries({ queryKey: PK.all });
    },
  });
}

export function useApproveStage(pipelineId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ stageId, notes }: { stageId: string; notes?: string }) =>
      approveStage(pipelineId, stageId, notes),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: PK.detail(pipelineId) });
      qc.invalidateQueries({ queryKey: PK.all });
    },
  });
}

export const useStagePeople = (pipelineId: string, stageId: string, enabled: boolean) =>
  useQuery({ queryKey: [...PK.detail(pipelineId), "people", stageId], queryFn: () => fetchStagePeople(pipelineId, stageId), enabled });

/** After either the person may no longer see the deal, so every list is read again. */
export function useStageOwner(pipelineId: string, stageId: string) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (step: OwnerStep) => setStageOwner(pipelineId, stageId, step), onSuccess: () => qc.invalidateQueries() });
}
export function useRemindClient(pipelineId: string, stageId: string) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: () => remindClient(pipelineId, stageId), onSuccess: () => qc.invalidateQueries({ queryKey: PK.all }) });
}
export function useSendBack(pipelineId: string, stageId: string) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (step: BackStep) => sendStageBack(pipelineId, stageId, step), onSuccess: () => qc.invalidateQueries() });
}

export function useRecordCreditDecision(pipelineId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreditDecisionPayload) => recordCreditDecision(pipelineId, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: PK.detail(pipelineId) });
      qc.invalidateQueries({ queryKey: PK.all });
    },
  });
}

export function useCloseDeal(pipelineId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ outcome, reason }: { outcome: "declined" | "withdrawn"; reason: string }) =>
      closeDeal(pipelineId, outcome, reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: PK.detail(pipelineId) });
      qc.invalidateQueries({ queryKey: PK.all });
    },
  });
}
