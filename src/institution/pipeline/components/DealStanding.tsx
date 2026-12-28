/** Where the deal stands, in words: who has it, what is still needed, what comes after. Written by the server. */
import type { ReactNode } from 'react'
import { SkeletonCard } from '@/institution/components/primitives'
import { AssignTask } from '@/institution/tasks/components/AssignTask'
import type { PipelineDetail } from '../types/pipeline'
import { useStanding, type Standing } from '../api/report'

const TONE: Record<Standing['tone'], string> = {
  going: 'border-ficium/25 bg-ficium/4', waiting: 'border-amber-300 bg-amber-50', late: 'border-red-300 bg-red-50',
  done: 'border-green-300 bg-green-50', stopped: 'border-line bg-white',
}

export function DealStanding({ deal }: { deal: PipelineDetail }) {
  const { data: s, isLoading } = useStanding(deal.id)
  if (isLoading) return <SkeletonCard />
  if (!s) return null   // the stages below say it too
  // Credit approval picks its own people, and a department gives out its own steps. Any other stage can be given to somebody.
  const stage = deal.stages.find((x) => !x.work.department_key && (x.status === 'active' || (x.status === 'awaiting_approval' && !x.approval_route)))
  return (
    <section aria-label="Where it stands" className={`rounded-2xl border px-4 py-3.5 ${TONE[s.tone]}`}>
      <p className="text-[15px] font-semibold text-ink">{s.headline}</p>
      <dl className="mt-2.5 flex flex-wrap gap-x-8 gap-y-2 text-[13.5px]">
        <Fact label="Stage">{s.number} of {s.of}</Fact>
        {(s.waiting_for || stage) && <Fact label="Waiting for">{s.waiting_for ?? 'Nobody in particular'}</Fact>}
        {s.then && <Fact label="After this">{s.then}</Fact>}
      </dl>
      {s.holding.length > 0 && (
        <div className="mt-3 text-[13.5px]">
          <p className="text-muted">Still needed</p>
          <ul className="mt-0.5 list-disc pl-5 space-y-0.5 text-ink">{s.holding.map((h) => <li key={h}>{h}</li>)}</ul>
        </div>
      )}
      {stage && (
        <div className="mt-3 -ml-3">
          <AssignTask pipelineId={deal.id} label="Assign this stage" about={{ label: stage.label, stageId: stage.id, dueAt: stage.sla_due_at,
            what: stage.status === 'active' ? 'Finish this stage' : 'Check and approve this stage' }} />
        </div>
      )}
    </section>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return <div><dt className="text-muted text-[13px]">{label}</dt><dd className="font-semibold text-ink first-letter:uppercase">{children}</dd></div>
}
