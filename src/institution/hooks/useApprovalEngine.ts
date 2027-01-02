// =============================================================
// Ficium Portal — Approval Engine + E-Signature hooks
// Backend: ficium-portal-api /approval-engine/*, /esign/*
//
// Kept in a separate file/QK namespace from useInstitution.ts to avoid
// touching the existing maker-checker hooks (usePendingActions etc.) —
// the two systems coexist; this module is additive.
// =============================================================
import { useQuery, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { portalApi } from '@/shared/lib/portalApi'
import type {
  Committee, CommitteeMember, ApprovalTemplate, DoaRule, DoaConditions,
  ApprovalInboxItem, SimulateResult, EntityType,
  VoteAction, Delegation,
} from '@/institution/types/approvalEngine'
import { poll30s } from '@/shared/lib/polling'

const AEQK = {
  committees: ['approval-engine', 'committees'] as const,
  templates:  ['approval-engine', 'templates'] as const,
  doaRules:   (et: string) => ['approval-engine', 'doa-rules', et] as const,
  inbox:      ['approval-engine', 'inbox'] as const,
  instance:   (id: string) => ['approval-engine', 'instance', id] as const,
  analytics:  ['approval-engine', 'analytics'] as const,
  delegations: ['approval-engine', 'delegations'] as const,
} as const

/** A change to who approves credit: made now, or waiting for a second administrator. */
interface Asked { status: 'executed' | 'pending_approval'; pending: boolean; action_id: string }

/** Refreshes the list, and what waits for a second person. */
const refresh = (qc: QueryClient, queryKey: readonly string[]) =>
  Promise.all([queryKey, ['pending-actions'], ['portal-badges']].map((k) => qc.invalidateQueries({ queryKey: k })))

// ─── Committees ───────────────────────────────────────────────

export function useApprovalCommittees() {
  return useQuery<Committee[]>({
    queryKey: AEQK.committees,
    queryFn: () => portalApi.get<Committee[]>('/approval-engine/committees'),
  })
}

export function useCreateCommittee() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: {
      name: string; description?: string | null
      quorum_type: Committee['quorum_type']; quorum_value: number | null
      tie_break: Committee['tie_break']; allow_abstain: boolean
    }) => portalApi.post<{ id: string }>('/approval-engine/committees', body),
    onSuccess: () => qc.invalidateQueries({ queryKey: AEQK.committees }),
  })
}

export function useAddCommitteeMember(committeeId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: Pick<CommitteeMember, 'member_id' | 'role' | 'is_voting' | 'valid_from'>) =>
      portalApi.post<Asked>(`/approval-engine/committees/${committeeId}/members`, body),
    onSuccess: () => refresh(qc, AEQK.committees),
  })
}

export function useEndCommitteeMembership(committeeId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (memberRowId: string) =>
      portalApi.delete<Asked>(`/approval-engine/committees/${committeeId}/members/${memberRowId}`),
    onSuccess: () => refresh(qc, AEQK.committees),
  })
}

// ─── Delegations ───────────────────────────────────────────────

export function useDelegations() {
  return useQuery<Delegation[]>({
    queryKey: AEQK.delegations,
    queryFn: () => portalApi.get<Delegation[]>('/approval-engine/delegations'),
  })
}

export function useCreateDelegation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: {
      from_member: string; to_member: string; scope?: string
      reason: string; valid_from: string; valid_to: string
    }) => portalApi.post<Asked>('/approval-engine/delegations', body),
    onSuccess: () => refresh(qc, AEQK.delegations),
  })
}

export function useRevokeDelegation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (delegationId: string) =>
      portalApi.delete(`/approval-engine/delegations/${delegationId}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: AEQK.delegations }),
  })
}

// ─── Templates ────────────────────────────────────────────────

export function useApprovalTemplates() {
  return useQuery<ApprovalTemplate[]>({
    queryKey: AEQK.templates,
    queryFn: () => portalApi.get<ApprovalTemplate[]>('/approval-engine/templates'),
  })
}

export function useCreateApprovalTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { name: string; entity_type: EntityType; stages: ApprovalTemplate['stages'] }) =>
      portalApi.post<{ id: string }>('/approval-engine/templates', body),
    onSuccess: () => qc.invalidateQueries({ queryKey: AEQK.templates }),
  })
}

export function useActivateTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (templateId: string) =>
      portalApi.post<{ status: string }>(`/approval-engine/templates/${templateId}/activate`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: AEQK.templates }),
  })
}

// ─── DoA routing + simulator ──────────────────────────────────

export function useDoaRules(entityType: EntityType) {
  return useQuery<DoaRule[]>({
    queryKey: AEQK.doaRules(entityType),
    queryFn: () => portalApi.get<DoaRule[]>(`/approval-engine/doa-rules?entity_type=${entityType}`),
  })
}

export function useCreateDoaRule(entityType: EntityType) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { priority: number; conditions: DoaConditions; template_id: string }) =>
      portalApi.post<Asked>('/approval-engine/doa-rules', { entity_type: entityType, ...body }),
    onSuccess: () => refresh(qc, AEQK.doaRules(entityType)),
  })
}

export function useSimulateRouting() {
  return useMutation({
    mutationFn: (body: {
      entity_type: EntityType; amount?: number; risk_tier?: string
      department?: string; product_type?: string; secured?: boolean; tenor_months?: number
    }) => portalApi.post<SimulateResult>('/approval-engine/doa-rules/simulate', body),
  })
}

// ─── Runtime: inbox, instance, cast, withdraw ─────────────────

export function useApprovalInbox(options?: { enabled?: boolean }) {
  return useQuery<ApprovalInboxItem[]>({
    queryKey: AEQK.inbox,
    enabled: options?.enabled ?? true,
    queryFn: () => portalApi.get<ApprovalInboxItem[]>('/approval-engine/inbox'),
    refetchInterval: poll30s, // keep SLA countdowns honest (backs off when tab hidden)
    refetchOnWindowFocus: true,
  })
}

export function useCastApprovalVote(instanceId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: {
      stage_instance_id: string; action: VoteAction
      comment?: string; checklist_state?: Record<string, boolean>
    }) => portalApi.post<{ stage_status: string }>(`/approval-engine/instances/${instanceId}/actions`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: AEQK.inbox })
      qc.invalidateQueries({ queryKey: AEQK.instance(instanceId) })
      qc.invalidateQueries({ queryKey: AEQK.analytics })
    },
  })
}

// E-signature hooks now live in institution/esign/hooks/useEsign.ts —
// e-sign is its own module and should not depend on the approval engine's
// hook file for its data layer.
