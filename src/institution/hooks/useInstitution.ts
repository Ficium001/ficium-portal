// =============================================================
// Ficium 3 — Institution Portal Hooks
//
// All data flows through ficium-portal-api (FastAPI on Railway).
// No direct Supabase reads remain in this file.
//
// Hooks:
//   useMyInstitution, useMyRole, useInstitutionUsers   → /institutions /members
//   useMarketplace                                      → /marketplace/requests
//   useMyBids                                          → /marketplace/my-bids
//   useApprovalQueue(+Counts), useApproveAction, useRejectAction → /approvals/*
//   useWebhooks …, useApiKeys …                        → /webhooks /api-keys
//   useProducts                                        → /products
//   useAuditEvents                                     → /audit
// =============================================================
import { useInfiniteQuery, useQuery, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { portalApi } from '@/shared/lib/portalApi'
import type {
  Institution, InstitutionUser, InstitutionMember, InstitutionBid,
  MarketplaceRequest, InstitutionWebhook, CreatedWebhook, WebhookEventInfo,
  Product, AuditEvent,
  BenefitCategory, Benefit, DocType, InstitutionDoc, ComplianceGate,
  ApiKey, ApiKeyScope, ApiCallPage, CreatedApiKey, WebhookDeliveryPage, WebhookTestResult,
  ApprovalQueueState, ApprovalQueuePage, ApprovalQueueCounts,
} from '@/institution/types/institution'
import { poll30s, poll60s } from '@/shared/lib/polling'

const QK = {
  institution:      ['institution'] as const,
  institutionUsers: ['institution', 'users'] as const,
  marketplace:      ['marketplace'] as const,
  myBids:           ['my-bids'] as const,
  pendingActions:   ['pending-actions'] as const,
  webhooks:         ['webhooks'] as const,
  webhookEvents:    ['webhook-events'] as const,
  apiKeys:          ['api-keys'] as const,
  apiKeyScopes:     ['api-key-scopes'] as const,
  products:         ['products'] as const,
  audit:            ['audit'] as const,
  benefitCats:      ['benefit-categories'] as const,
  benefits:         ['benefits'] as const,
  docTypes:         ['doc-types'] as const,
  documents:        ['documents'] as const,
  compliance:       ['compliance'] as const,
} as const

// ─── useMyInstitution ─── portal-api /institutions/me ────────
export function useMyInstitution(options?: { enabled?: boolean }) {
  return useQuery<Institution>({
    queryKey: QK.institution,
    queryFn: () => portalApi.get<Institution>('/institutions/me'),
    staleTime: 5 * 60 * 1000,
    enabled: options?.enabled ?? true,
  })
}

// ─── useMyRole ─── portal-api /members/me ────────────────────
export function useMyRole() {
  return useQuery<InstitutionUser>({
    queryKey: [...QK.institutionUsers, 'me'],
    queryFn: () => portalApi.get<InstitutionUser>('/members/me'),
    staleTime: 10 * 60 * 1000,
  })
}

// ─── useMarketplace ─── portal-api /marketplace/requests ─────
export function useMarketplace(productCode?: string, options?: { enabled?: boolean }) {
  return useQuery<MarketplaceRequest[]>({
    queryKey: [...QK.marketplace, productCode],
    enabled: options?.enabled ?? true,
    queryFn: () => {
      const path = productCode
        ? `/marketplace/requests?product_type=${encodeURIComponent(productCode)}`
        : '/marketplace/requests'
      return portalApi.get<MarketplaceRequest[]>(path)
    },
    refetchInterval: poll30s,
    refetchOnWindowFocus: true,
    staleTime: 60 * 1000,
  })
}

// ─── useMyBids ─── portal-api /marketplace/my-bids ───────────
export function useMyBids(status?: string, options?: { enabled?: boolean }) {
  return useQuery<InstitutionBid[]>({
    queryKey: [...QK.myBids, status],
    enabled: options?.enabled ?? true,
    queryFn: () => {
      const path = status
        ? `/marketplace/my-bids?status=${encodeURIComponent(status)}`
        : '/marketplace/my-bids'
      return portalApi.get<InstitutionBid[]>(path)
    },
    staleTime: 5 * 60 * 1000,
  })
}

// ─── useWithdrawBid ─── portal-api /marketplace/bids/{id}/withdraw ───
// Goes through governance as bid.withdraw (four-eyes on by default, switchable in
// Setup > Controls). "withdrawn" means four-eyes is off and it already took effect.
export type WithdrawBidResult = { action_id: string; status: 'pending_approval' | 'withdrawn' }

export function useWithdrawBid() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ bidId, reason }: { bidId: string; reason: string }) =>
      portalApi.post<WithdrawBidResult>(`/marketplace/bids/${bidId}/withdraw`, { reason }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK.pendingActions })
      qc.invalidateQueries({ queryKey: QK.myBids })
    },
  })
}

// ─── useRejectRequest ─── portal-api /marketplace/requests/{id}/reject ───
// Direct action, not routed through maker-checker: declining a request
// commits no capital and carries none of the risk a bid does, so unlike
// an offer it doesn't go through governance.
export function useRejectRequest() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ requestId, reason }: { requestId: string; reason?: string }) =>
      portalApi.post<{ ok: boolean; status: string }>(
        `/marketplace/requests/${requestId}/reject`,
        { reason: reason ?? null },
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK.marketplace })
      qc.invalidateQueries({ queryKey: QK.audit })
    },
  })
}

// ─── useApprovalQueue ─── portal-api /approvals/queue ────────
/**
 * One lifecycle state of the approval queue (pending / expired / authorised /
 * rejected). The server reports the EFFECTIVE state, so a pending action past
 * its expiry arrives as expired. Keys sit under QK.pendingActions so approve
 * and reject refresh every tab and the counts in one invalidation.
 */
export function useApprovalQueue(
  scope: 'bids' | 'internal', state: ApprovalQueueState, limit = 50,
) {
  return useQuery<ApprovalQueuePage>({
    queryKey: [...QK.pendingActions, 'queue', scope, state, limit],
    queryFn: () => portalApi.get<ApprovalQueuePage>(
      `/approvals/queue?scope=${scope}&state=${state}&limit=${limit}`,
    ),
    placeholderData: (prev) => prev,
    refetchInterval: state === 'pending' ? poll60s : false,
    refetchOnWindowFocus: true,
  })
}

export function useApprovalQueueCounts(scope: 'bids' | 'internal') {
  return useQuery<ApprovalQueueCounts>({
    queryKey: [...QK.pendingActions, 'counts', scope],
    queryFn: () => portalApi.get<ApprovalQueueCounts>(`/approvals/queue/counts?scope=${scope}`),
    refetchInterval: poll60s,
    refetchOnWindowFocus: true,
  })
}

/** A decision may have been about an API key or a webhook. */
function refreshIntegrations(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: QK.apiKeys })
  qc.invalidateQueries({ queryKey: QK.webhooks })
}

// ─── useApproveAction ─── portal-api /approvals/{id}/approve ─
export function useApproveAction() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ actionId, note }: { actionId: string; note?: string }) =>
      portalApi.post(`/approvals/${actionId}/approve`, { note: note ?? null }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK.pendingActions })
      qc.invalidateQueries({ queryKey: QK.myBids })
      qc.invalidateQueries({ queryKey: QK.audit })
      refreshIntegrations(qc)
    },
  })
}

// ─── useRejectAction ─── portal-api /approvals/{id}/reject ───
export function useRejectAction() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ actionId, note }: { actionId: string; note: string }) =>
      portalApi.post(`/approvals/${actionId}/reject`, { note }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK.pendingActions })
      qc.invalidateQueries({ queryKey: QK.audit })
      refreshIntegrations(qc)
    },
  })
}

// ─── useProducts ─── portal-api /products ────────────────────
export function useProducts() {
  return useQuery<Product[]>({
    queryKey: QK.products,
    queryFn: () => portalApi.get<Product[]>('/products'),
    staleTime: 60 * 60 * 1000,
  })
}

// ─── useAuditEvents ─── portal-api /audit ────────────────────
export function useAuditEvents(limit = 50, enabled = true) {
  return useQuery<AuditEvent[]>({
    queryKey: [...QK.audit, limit],
    queryFn: () => portalApi.get<AuditEvent[]>(`/audit?limit=${limit}`),
    placeholderData: (prev) => prev,
    enabled,
    staleTime: 5 * 60 * 1000,
  })
}

// ─── useInstitutionUsers ─── portal-api /members ─────────────
export function useInstitutionUsers(enabled = true) {
  return useQuery<InstitutionMember[]>({
    queryKey: QK.institutionUsers,
    queryFn: () => portalApi.get<InstitutionMember[]>('/members'),
    enabled,
  })
}

// ─── useBenefitCategories ─── portal-api /benefits/categories ─
export function useBenefitCategories() {
  return useQuery({
    queryKey: QK.benefitCats,
    queryFn:  () => portalApi.get<BenefitCategory[]>('/benefits/categories'),
    staleTime: 24 * 60 * 60 * 1000, // reference data — 24h
  })
}

// ─── useBenefits ─── portal-api /benefits ─────────────────────
export function useBenefits() {
  return useQuery({
    queryKey: QK.benefits,
    queryFn:  () => portalApi.get<Benefit[]>('/benefits'),
    staleTime: 2 * 60 * 1000,
  })
}

/** Every benefit change goes through four-eyes per the bank's Controls switch. */
export interface BenefitChangeResult {
  pending:   boolean
  status:    'executed' | 'pending_approval'
  action_id: string
}

// ─── useCreateBenefit ─────────────────────────────────────────
export function useCreateBenefit() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: Partial<Benefit>) =>
      portalApi.post<BenefitChangeResult>('/benefits', payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK.benefits })
      qc.invalidateQueries({ queryKey: QK.pendingActions })
    },
  })
}

// ─── useUpdateBenefit ─────────────────────────────────────────
export function useUpdateBenefit() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...payload }: Partial<Benefit> & { id: string }) =>
      portalApi.put<BenefitChangeResult>(`/benefits/${id}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK.benefits })
      qc.invalidateQueries({ queryKey: QK.pendingActions })
    },
  })
}

// ─── useDeactivateBenefit ─────────────────────────────────────
export function useDeactivateBenefit() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      portalApi.delete<BenefitChangeResult>(`/benefits/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK.benefits })
      qc.invalidateQueries({ queryKey: QK.pendingActions })
    },
  })
}

// ─── useDocTypes ─── portal-api /documents/types ──────────────
export function useDocTypes() {
  return useQuery({
    queryKey: QK.docTypes,
    queryFn:  () => portalApi.get<DocType[]>('/documents/types'),
    staleTime: 24 * 60 * 60 * 1000,
  })
}

// ─── useDocuments ─── portal-api /documents ───────────────────
export function useDocuments() {
  return useQuery({
    queryKey: QK.documents,
    queryFn:  () => portalApi.get<InstitutionDoc[]>('/documents'),
    staleTime: 60 * 1000,
  })
}

// ─── useCompliance ─── portal-api /documents/compliance ───────
export function useCompliance() {
  return useQuery({
    queryKey: QK.compliance,
    queryFn:  () => portalApi.get<ComplianceGate>('/documents/compliance'),
    staleTime: 2 * 60 * 1000,
  })
}

// ─── useRegisterDocument ─────────────────────────────────────
export function useRegisterDocument() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: {
      doc_type_id: string
      storage_path: string
      file_name: string
      mime_type?: string
      expiry_date?: string
    }) => portalApi.post<InstitutionDoc>('/documents', payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK.documents })
      qc.invalidateQueries({ queryKey: QK.compliance })
    },
  })
}

// ─── API keys ─── portal-api /api-keys (administrators only) ─
// Creating asks a second administrator in the Inbox; revoking is immediate.
export function useApiKeys(enabled: boolean) {
  return useQuery<ApiKey[]>({
    queryKey: QK.apiKeys,
    queryFn:  () => portalApi.get<ApiKey[]>('/api-keys'),
    refetchInterval: poll30s,        // somebody else approves it
    enabled,
  })
}

export function useApiKeyScopes(enabled: boolean) {
  return useQuery<ApiKeyScope[]>({
    queryKey: QK.apiKeyScopes,
    queryFn:  () => portalApi.get<ApiKeyScope[]>('/api-keys/scopes'),
    staleTime: 60 * 60 * 1000,
    enabled,
  })
}

export function useCreateApiKey() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (key: { label: string; scopes: string[]; expires_days: number }) =>
      portalApi.post<CreatedApiKey>('/api-keys', key),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK.apiKeys })
      qc.invalidateQueries({ queryKey: QK.pendingActions })
    },
  })
}

/** A new key with the same rights; once approved, both work for `overlap_days`. */
export function useReplaceApiKey() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; expires_days: number; overlap_days: number }) =>
      portalApi.post<CreatedApiKey>(`/api-keys/${id}/replace`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK.apiKeys })
      qc.invalidateQueries({ queryKey: QK.pendingActions })
    },
  })
}

export interface ApiCallFilter { keyId: string; failed: boolean; q: string; until: string }

export function useApiCalls({ keyId, failed, q, until }: ApiCallFilter, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ['api-calls', keyId, failed, q, until],
    queryFn: ({ pageParam }) => {
      const p = new URLSearchParams({ result: failed ? 'failed' : 'all' })
      if (keyId) p.set('key_id', keyId)
      if (q) p.set('q', q)
      if (until) p.set('until', until)
      if (pageParam) { p.set('until', pageParam.until); p.set('before', String(pageParam.before)) }
      return portalApi.get<ApiCallPage>(`/api-keys/calls?${p}`)
    },
    initialPageParam: null as ApiCallPage['next'],
    getNextPageParam: (last) => last.next,
    staleTime: 0,
    enabled,
  })
}

export function useRevokeApiKey() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => portalApi.post<{ status: string }>(`/api-keys/${id}/revoke`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK.apiKeys })
      qc.invalidateQueries({ queryKey: QK.pendingActions })
    },
  })
}

// ─── Webhooks ─── portal-api /webhooks (administrators only) ──
// New endpoints and changes ask a second administrator; pause, resume and delete are immediate.
export function useWebhooks(enabled: boolean) {
  return useQuery<InstitutionWebhook[]>({
    queryKey: QK.webhooks,
    queryFn:  () => portalApi.get<InstitutionWebhook[]>('/webhooks'),
    refetchInterval: poll30s,
    enabled,
  })
}

/** The catalog lives on the server: one list for validation, the guide and this screen. */
export function useWebhookEvents() {
  return useQuery<WebhookEventInfo[]>({
    queryKey: QK.webhookEvents,
    queryFn:  () => portalApi.get<WebhookEventInfo[]>('/webhooks/events'),
    staleTime: 60 * 60 * 1000,
  })
}

export function useWebhookDeliveries(webhookId: string, limit: number) {
  return useQuery<WebhookDeliveryPage>({
    queryKey: [...QK.webhooks, webhookId, 'deliveries', limit],
    queryFn:  () => portalApi.get<WebhookDeliveryPage>(`/webhooks/${webhookId}/deliveries?limit=${limit}`),
    refetchInterval: poll30s,
    placeholderData: (previous) => previous,
  })
}

/** After any change the endpoint and its log are read again (the log's key starts with QK.webhooks). */
function useWebhookMutation<Input, Output>(mutationFn: (input: Input) => Promise<Output>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK.webhooks })
      qc.invalidateQueries({ queryKey: QK.pendingActions })
    },
  })
}

export interface WebhookSettings { label: string; endpoint_url: string; event_types: string[] }

export const useCreateWebhook = () =>
  useWebhookMutation((hook: WebhookSettings) => portalApi.post<CreatedWebhook>('/webhooks', hook))

export const useChangeWebhook = () =>
  useWebhookMutation(({ id, ...changes }: Partial<WebhookSettings> & { id: string }) =>
    portalApi.put<InstitutionWebhook>(`/webhooks/${id}`, changes))

export const useSwitchWebhook = () =>
  useWebhookMutation(({ id, on }: { id: string; on: boolean }) =>
    portalApi.post<InstitutionWebhook>(`/webhooks/${id}/${on ? 'resume' : 'pause'}`, {}))

export const useDeleteWebhook = () =>
  useWebhookMutation((id: string) => portalApi.delete<void>(`/webhooks/${id}`))

/** The new signing secret, shown once. The old one also signs for `keep_old_days`. */
export const useReplaceSecret = () =>
  useWebhookMutation(({ id, ...body }: { id: string; keep_old_days: number }) =>
    portalApi.post<CreatedWebhook>(`/webhooks/${id}/secret`, body))

export const useEndOldSecret = () =>
  useWebhookMutation((id: string) => portalApi.post<InstitutionWebhook>(`/webhooks/${id}/secret/end-old`, {}))

/** One event, or without `deliveryId` all that were not delivered. */
export const useResendEvents = () =>
  useWebhookMutation(({ id, deliveryId }: { id: string; deliveryId?: string }) =>
    portalApi.post<{ events: number }>(`/webhooks/${id}/resend`, { delivery_id: deliveryId ?? null }))

export const useTestWebhook = () =>
  useWebhookMutation((id: string) => portalApi.post<WebhookTestResult>(`/webhooks/${id}/test`, {}))
