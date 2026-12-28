/** The conversation of a question: every reply, and a box for whoever's move it is. */
import { useId, useState } from 'react'
import { Btn, InlineAlert, inputCls } from '@/institution/components/primitives'
import { dateTime } from '@/institution/bids/lib/bids'
import { useFinishTask, useReply, type DealTask } from '../api'
import { reason } from '../words'

export function Replies({ task }: { task: DealTask }) {
  const id = useId()
  const reply = useReply(), finish = useFinishTask()
  const [body, setBody] = useState('')
  const failed = reply.error ?? finish.error
  return (
    <div className="mt-2 space-y-2.5">
      {task.messages.length > 0 && (
        <ol className="space-y-2 pl-3 border-l-2 border-line" aria-label="Replies">
          {task.messages.map((m, i) => (
            <li key={i} className="text-[13.5px]"><span className="font-semibold text-ink">{m.by}</span> <span className="text-muted text-[13px]">{dateTime(m.at)}</span><p className="text-ink whitespace-pre-line">{m.body}</p></li>
          ))}
        </ol>
      )}
      {task.can_reply && (
        <div className="space-y-2">
          <label htmlFor={id} className="sr-only">Reply</label>
          <textarea id={id} rows={2} maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} className={`${inputCls} resize-none`}
            placeholder={task.asked_by_me ? 'Add something' : `Answer ${task.asked_by_name}`} />
          {!!failed && <InlineAlert variant="error">{reason(failed)}</InlineAlert>}
          <div className="flex flex-wrap gap-2">
            <Btn size="sm" variant={task.waits_for_me ? 'primary' : 'secondary'} disabled={!body.trim()} loading={reply.isPending} onClick={() => reply.mutate({ id: task.id, body: body.trim() }, { onSuccess: () => setBody('') })}>Reply</Btn>
            {task.can_finish && task.messages.length > 0 && <Btn size="sm" variant="secondary" loading={finish.isPending} onClick={() => finish.mutate({ id: task.id })}>That answers it</Btn>}
          </div>
        </div>
      )}
    </div>
  )
}
