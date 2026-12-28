/** What a step waits for: the client's papers, with a reminder in one press, or a colleague's answer. */
import { BellRing } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Btn, InlineAlert } from '@/institution/components/primitives'
import { useRemindClient } from '../hooks/usePipeline'
import { daysSince, waitingWords } from '../lib/steps'
import type { StageInstance } from '../types/pipeline'

export function WaitsFor({ stage, pipelineId }: { stage: StageInstance; pipelineId: string }) {
  const remind = useRemindClient(pipelineId, stage.id)
  const { client, question } = stage.waiting ?? {}
  const mayRemind = stage.work.can_do || stage.work.can_give
  // The server allows one a day.
  const justDone = !!client?.reminded_at && Date.now() - new Date(client.reminded_at).getTime() < 20 * 3_600_000
  return (
    <div className="space-y-2">
      {client && (
        <div className="rounded-xl bg-sky-50 border border-sky-200 px-3 py-2.5 text-[13px] text-sky-950 space-y-2">
          <p><span className="font-semibold">{waitingWords({ client })}:</span> {client.papers.join(', ')}. <Link to="?tab=documents" className="font-semibold underline underline-offset-2">Open Documents</Link></p>
          <p className="text-sky-900/80">{client.paused ? 'Your time for this step has stopped until they answer.' : 'Your time for this step goes on.'}
            {client.reminded_at && ` Last reminded ${daysSince(client.reminded_at) === 'today' ? 'today' : `${daysSince(client.reminded_at)} ago`}.`}</p>
          {mayRemind && <Btn size="sm" variant="secondary" icon={BellRing} loading={remind.isPending} disabled={justDone} onClick={() => remind.mutate()}>{justDone ? 'Reminded' : 'Remind the client'}</Btn>}
          {remind.isError && <InlineAlert variant="error">{remind.error.message}</InlineAlert>}
        </div>
      )}
      {question && <p className="text-[13px] text-ink">{waitingWords({ question })}. The conversation is under Tasks and questions above.</p>}
    </div>
  )
}
