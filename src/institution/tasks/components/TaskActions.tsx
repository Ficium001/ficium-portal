/** What the reader may do with a task: finish it with an answer, pass it on, or cancel it. */
import { useId, useState } from 'react'
import { Btn, InlineAlert, Modal, inputCls } from '@/institution/components/primitives'
import { useCancelTask, useFinishTask, usePassTask, type DealTask } from '../api'
import { reason } from '../words'
import { PeoplePicker } from './PeoplePicker'

type Doing = 'done' | 'pass' | 'cancel'

export function TaskActions({ task }: { task: DealTask }) {
  const [doing, setDoing] = useState<Doing | null>(null)
  const close = () => setDoing(null)
  const TITLE: Record<Doing, string> = { done: 'Mark as done', pass: 'Pass it on', cancel: 'Cancel this task' }
  return (
    <>
      {task.can_finish && !task.question && <Btn size="sm" variant="secondary" onClick={() => setDoing('done')}>Done</Btn>}
      {task.can_pass && <Btn size="sm" variant="ghost" onClick={() => setDoing('pass')}>Pass on</Btn>}
      {task.can_cancel && <Btn size="sm" variant="ghost" onClick={() => setDoing('cancel')}>Cancel</Btn>}
      {doing && (
        <Modal open onClose={close} title={TITLE[doing]} width="max-w-md">
          <div className="space-y-4">
            <p className="text-[14px] text-ink whitespace-pre-line">{task.what}</p>
            {doing === 'done' ? <Finish task={task} onClose={close} /> : doing === 'pass' ? <Pass task={task} onClose={close} /> : <Cancel task={task} onClose={close} />}
          </div>
        </Modal>
      )}
    </>
  )
}

interface Part { task: DealTask; onClose: () => void }

function Buttons({ error, pending, label, onGo, onClose, danger = false }: { error: unknown; pending: boolean; label: string; onGo: () => void; onClose: () => void; danger?: boolean }) {
  return (
    <>
      {!!error && <InlineAlert variant="error">{reason(error)}</InlineAlert>}
      <div className="flex justify-end gap-2">
        <Btn variant="ghost" onClick={onClose}>Back</Btn>
        <Btn variant={danger ? 'danger' : 'primary'} loading={pending} onClick={onGo}>{label}</Btn>
      </div>
    </>
  )
}

function Finish({ task, onClose }: Part) {
  const id = useId()
  const finish = useFinishTask()
  const [answer, setAnswer] = useState('')
  return (
    <>
      {!task.asked_by_me && (
        <div>
          <label htmlFor={id} className="block text-[13px] font-semibold text-ink mb-1.5">Answer for {task.asked_by_name} <span className="font-normal text-muted">(optional)</span></label>
          <textarea id={id} rows={3} maxLength={1000} value={answer} onChange={(e) => setAnswer(e.target.value)} className={`${inputCls} resize-none`} />
        </div>
      )}
      <Buttons error={finish.error} pending={finish.isPending} label="Mark as done" onClose={onClose}
        onGo={() => finish.mutate({ id: task.id, answer: answer.trim() || undefined }, { onSuccess: onClose })} />
    </>
  )
}

function Pass({ task, onClose }: Part) {
  const pass = usePassTask()
  const [to, setTo] = useState<string[]>([])
  return (
    <>
      <PeoplePicker label="Who takes it over" single value={to} onChange={setTo} />
      <Buttons error={pass.error} pending={pass.isPending} label="Pass on" onClose={onClose}
        onGo={() => { if (to[0]) pass.mutate({ id: task.id, to: to[0] }, { onSuccess: onClose }) }} />
    </>
  )
}

function Cancel({ task, onClose }: Part) {
  const cancel = useCancelTask()
  return (
    <>
      <p className="text-[14px] text-muted">{task.is_mine ? 'It leaves your list.' : `It leaves ${task.assignee_name}'s list.`} The deal keeps a record of it.</p>
      <Buttons danger error={cancel.error} pending={cancel.isPending} label="Cancel task" onClose={onClose} onGo={() => cancel.mutate(task.id, { onSuccess: onClose })} />
    </>
  )
}
