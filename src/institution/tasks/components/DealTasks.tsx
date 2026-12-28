/** The tasks of one deal, on its Overview: who has what, by when, and the answers. */
import { Fold, InlineAlert } from '@/institution/components/primitives'
import { useDealTasks, type DealTask } from '../api'
import { STATE, dueWords } from '../words'
import { AskQuestion, AssignTask } from './AssignTask'
import { Replies } from './Replies'
import { TaskActions } from './TaskActions'

export function DealTasks({ pipelineId, closed }: { pipelineId: string; /** The deal was declined or withdrawn: nothing more to ask. */ closed: boolean }) {
  const { data = [], isError } = useDealTasks(pipelineId)
  const open = data.filter((t) => t.status === 'open')
  const over = data.filter((t) => t.status !== 'open')
  if (closed && data.length === 0) return null
  return (
    <section aria-labelledby="deal-tasks">
      <div className="flex items-center justify-between gap-3 mb-2">
        <h2 id="deal-tasks" className="text-[13px] font-semibold text-ink">Tasks and questions</h2>
        {!closed && <div className="flex flex-wrap justify-end gap-1"><AskQuestion pipelineId={pipelineId} label="Ask" /><AssignTask pipelineId={pipelineId} label="Assign a task" variant="secondary" /></div>}
      </div>
      {isError ? <InlineAlert variant="error">The tasks could not be loaded. Refresh to try again.</InlineAlert>
        : open.length === 0 ? <p className="text-[13.5px] text-muted py-2">{over.length ? 'Nothing is open.' : 'Nobody has been asked for anything on this deal yet.'}</p>
        : <ul className="border-t border-line">{open.map((t) => <Task key={t.id} t={t} />)}</ul>}
      {over.length > 0 && <div className="-mt-px"><Fold title={`Finished tasks (${over.length})`}><ul className="border-t border-line">{over.map((t) => <Task key={t.id} t={t} />)}</ul></Fold></div>}
    </section>
  )
}

function Task({ t }: { t: DealTask }) {
  const open = t.status === 'open'
  return (
    <li className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-3 border-b border-line">
      <div className="min-w-0 flex-1 basis-64">
        <p className={`text-[14px] whitespace-pre-line ${open ? 'font-semibold text-ink' : 'text-muted'}`}>{t.what}</p>
        <p className="text-[13px] text-muted mt-0.5">
          {open ? <>{t.question ? 'Waiting for' : 'With'} <span className="font-semibold text-ink">{t.waits_for_me ? 'you' : t.turn === 'asker' ? t.asked_by_name : t.assignee_name}</span></> : <>{STATE[t.status]}{t.status === 'done' && `, ${t.assignee_name}`}</>}
          {t.asked_by_name !== t.assignee_name && `, asked by ${t.asked_by_me ? 'you' : t.asked_by_name}`}
          {t.about_label && `, about ${t.about_label}`}
          {t.due_on && open && <>, <span className={t.late ? 'font-semibold text-red-700' : ''}>{dueWords(t)}</span></>}
        </p>
        {open && !t.assignee_can_act && <p className="text-[13px] text-amber-800 mt-0.5">{t.assignee_name} can no longer work on deals. Pass it on.</p>}
        {t.question && <Replies task={t} />}
        {t.answer && <p className="text-[13.5px] text-ink mt-1.5 pl-3 border-l-2 border-line whitespace-pre-line">{t.answer}</p>}
      </div>
      <div className="flex items-center gap-1.5"><TaskActions task={t} /></div>
    </li>
  )
}
