// =============================================================
// Ficium Portal — inst:doctemplates hooks
// Backend: ficium-portal-api /institution/doc-templates/*
// =============================================================
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { portalApi } from '@/shared/lib/portalApi'
import type {
  DocTemplate, DocTemplateVersion, DocGeneration, MergeField, DocCategory,
} from '../types/docTemplates'

const BASE = '/institution/doc-templates'

const DTQK = {
  templates:   ['doc-templates', 'list'] as const,
  versions:    (tid: string) => ['doc-templates', 'versions', tid] as const,
  mergeFields: ['doc-templates', 'merge-fields'] as const,
  generations: (etype: string, eid: string) =>
    ['doc-templates', 'generations', etype, eid] as const,
} as const

/**
 * Documents already generated against one entity (e.g. a deal).
 *
 * Lets a deal show its own documents, and lets the e-sign envelope flow offer
 * a real document to send rather than asking an operator to paste a storage
 * path by hand.
 */
export function useEntityGenerations(entityType: string, entityId: string | null) {
  return useQuery<DocGeneration[]>({
    queryKey: DTQK.generations(entityType, entityId ?? ''),
    queryFn: () => portalApi.get<DocGeneration[]>(
      `${BASE}/generations?entity_type=${encodeURIComponent(entityType)}`
      + `&entity_id=${encodeURIComponent(entityId ?? '')}`,
    ),
    enabled: !!entityId,
  })
}

// ─── Templates ────────────────────────────────────────────────

/**
 * `enabled` exists because the whole doc-templates router is guarded by
 * require_module('inst:doctemplates'). Callers outside that module (e.g. the
 * e-sign envelope modal, reachable with only inst:esign) must be able to skip
 * the request rather than fire a guaranteed 403.
 */
export function useDocTemplates(opts?: { enabled?: boolean }) {
  return useQuery<DocTemplate[]>({
    queryKey: DTQK.templates,
    queryFn: () => portalApi.get<DocTemplate[]>(BASE),
    enabled: opts?.enabled ?? true,
  })
}

export function useCreateDocTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: {
      code: string; name: string; description?: string | null
      doc_category: DocCategory; product_code?: string | null
    }) => portalApi.post<DocTemplate>(BASE, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: DTQK.templates }),
  })
}

export function useRetireTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (templateId: string) =>
      portalApi.post<DocTemplate>(`${BASE}/${templateId}/retire`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: DTQK.templates }),
  })
}

// ─── Versions (maker-checker) ─────────────────────────────────

export function useTemplateVersions(templateId: string | null) {
  return useQuery<DocTemplateVersion[]>({
    queryKey: DTQK.versions(templateId ?? 'none'),
    queryFn: () => portalApi.get<DocTemplateVersion[]>(`${BASE}/${templateId}/versions`),
    enabled: !!templateId,
  })
}

export function useUploadVersion(templateId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ file, changeNote }: { file: File; changeNote?: string }) => {
      const form = new FormData()
      form.append('file', file)
      if (changeNote) form.append('change_note', changeNote)
      return portalApi.postForm<DocTemplateVersion>(`${BASE}/${templateId}/versions`, form)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: DTQK.versions(templateId) })
      qc.invalidateQueries({ queryKey: DTQK.templates })
    },
  })
}

export function useDecideVersion(templateId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ versionId, action, note }: {
      versionId: string; action: 'approve' | 'reject'; note?: string
    }) => portalApi.post<DocTemplateVersion>(
      `${BASE}/${templateId}/versions/${versionId}/decide`,
      { action, note: note ?? null },
    ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: DTQK.versions(templateId) })
      qc.invalidateQueries({ queryKey: DTQK.templates })
    },
  })
}

// ─── Merge fields reference ───────────────────────────────────

export function useMergeFields() {
  return useQuery<MergeField[]>({
    queryKey: DTQK.mergeFields,
    queryFn: () => portalApi.get<MergeField[]>(`${BASE}/merge-fields`),
    staleTime: 60 * 60 * 1000, // canonical list — rarely changes
  })
}

// ─── Generation ───────────────────────────────────────────────

export function useGenerateDocument(templateId: string) {
  return useMutation({
    mutationFn: (body: {
      entity_type?: string; entity_id: string
      data_overrides?: Record<string, unknown>; output_pdf?: boolean
    }) => portalApi.post<DocGeneration>(`${BASE}/${templateId}/generate`, {
      entity_type: body.entity_type ?? 'loan_pipeline',
      entity_id: body.entity_id,
      data_overrides: body.data_overrides ?? {},
      output_pdf: body.output_pdf ?? true,
    }),
  })
}

/** Download a generated document and trigger a browser save. */
export async function downloadGeneration(generationId: string, fmt: 'pdf' | 'docx', fileName: string) {
  const blob = await portalApi.getBlob(`${BASE}/generations/${generationId}/download?fmt=${fmt}`)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

/** The uploaded Word file of one version, for the checker to read before approving it. */
export async function downloadVersion(templateId: string, versionId: string, fileName: string) {
  const blob = await portalApi.getBlob(`${BASE}/${templateId}/versions/${versionId}/download`)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

// ─── Offer setup ─── /institution/offer-setup/* ───────────────
// Checklist of what an institution needs before it can send an offer, and a
// one-click install of standard defaults. Installed items still need a
// second admin (dual control), which the checklist shows as "waiting".

export interface OfferSetupItem {
  key: 'second_person' | 'credit_department' | 'credit_chain' | 'offer_template'
  label: string
  state: 'done' | 'waiting' | 'todo'
  detail: string
  /** 'install' = covered by the install button; otherwise a link label. */
  action: string | null
  path: string | null
}

export interface OfferSetupStatus {
  complete: boolean
  can_install: boolean
  items: OfferSetupItem[]
  /** The departments that could decide on credit. Empty once there is a credit approval. */
  credit_departments: { key: string; name: string }[]
}

const SETUP_KEY = ['doc-templates', 'offer-setup'] as const

export function useOfferSetup() {
  return useQuery<OfferSetupStatus>({
    queryKey: SETUP_KEY,
    queryFn: () => portalApi.get<OfferSetupStatus>('/institution/offer-setup/status'),
  })
}

export function useInstallOfferDefaults() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (credit_department: string | null) => portalApi.post<OfferSetupStatus>('/institution/offer-setup/install', { credit_department }),
    onSuccess: (data) => {
      qc.setQueryData(SETUP_KEY, data)
      void qc.invalidateQueries({ queryKey: DTQK.templates })
    },
  })
}
