/** The proposal report as a PDF, for the people working on a deal and the people deciding its credit. */
import { FileText } from 'lucide-react'
import { Btn } from '@/institution/components/primitives'
import { useProposalReport } from '../api/report'

export function ReportButton({ pipelineId, reference }: { pipelineId: string; reference: string }) {
  const report = useProposalReport(pipelineId, reference)
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Btn size="sm" variant="secondary" icon={FileText} loading={report.isPending} onClick={() => report.mutate()}>Proposal report</Btn>
      {report.error && <span role="alert" className="text-[13px] text-red-700">{report.error.message}</span>}
    </span>
  )
}
