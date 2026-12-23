/** The proposal report: where a deal stands, in words, and the whole of it as a PDF (portal-api app/api/deal_report.py). */
import { useMutation, useQuery } from '@tanstack/react-query'
import { PK } from '@/institution/pipeline/hooks/usePipeline'
import { portalApi } from '@/shared/lib/portalApi'

export interface Standing {
  headline: string
  tone: 'going' | 'waiting' | 'late' | 'done' | 'stopped'
  stage: string | null
  number: number
  of: number
  since: string | null
  due: string | null
  /** Who has to move next. Null: nobody in particular has it. */
  waiting_for: string | null
  /** What still keeps the stage from being finished. */
  holding: string[]
  then: string | null
}

/** Under the deal's own key, so whatever changes the deal refreshes it. */
export const useStanding = (pipelineId: string) => useQuery({
  queryKey: [...PK.detail(pipelineId), 'standing'], queryFn: () => portalApi.get<Standing>(`/pipelines/${pipelineId}/standing`), staleTime: 20_000,
})

/** Made from the deal as it is at this moment, and saved to the person's device. */
export const useProposalReport = (pipelineId: string, reference: string) => useMutation({
  mutationFn: async () => {
    const url = URL.createObjectURL(await portalApi.getBlob(`/pipelines/${pipelineId}/report.pdf`))
    const a = document.createElement('a')
    a.href = url
    a.download = `Proposal ${reference}.pdf`
    document.body.appendChild(a)
    a.click()
    a.remove()
    // Safari still reads it after the click.
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  },
})
