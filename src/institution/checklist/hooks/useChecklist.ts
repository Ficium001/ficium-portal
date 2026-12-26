/** Document checklist queries. Changing a document refreshes the deal too (stage counts). */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PK } from '@/institution/pipeline/hooks/usePipeline'
import { fetchDealDocuments, reviewDealDocument, uploadDealDocument } from '../api/checklist'

const CK = {
  deal: (pid: string) => ['checklist', 'deal', pid] as const,
}

export function useDealDocuments(pipelineId: string, enabled = true) {
  return useQuery({
    queryKey: CK.deal(pipelineId),
    queryFn: () => fetchDealDocuments(pipelineId),
    enabled,
  })
}

function useRefreshDeal(pipelineId: string) {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: CK.deal(pipelineId) })
    qc.invalidateQueries({ queryKey: PK.detail(pipelineId) })
  }
}

export function useUploadDealDocument(pipelineId: string) {
  const refresh = useRefreshDeal(pipelineId)
  return useMutation({
    mutationFn: ({ docId, file }: { docId: string; file: File }) =>
      uploadDealDocument(pipelineId, docId, file),
    onSuccess: refresh,
  })
}

export function useReviewDealDocument(pipelineId: string) {
  const refresh = useRefreshDeal(pipelineId)
  return useMutation({
    mutationFn: ({ docId, action, note, seen }: { docId: string; action: 'verify' | 'reject' | 'waive'; note?: string; seen?: string | null }) =>
      reviewDealDocument(pipelineId, docId, action, note, seen),
    onSettled: refresh,   // also after a refusal: it may be because a new file arrived
  })
}
