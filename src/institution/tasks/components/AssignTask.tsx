/**
 * Ask colleagues to do something: on the whole deal, one stage or one document.
 * Each person gets a task of their own, a notice and an email.
 */
import { useId, useState } from 'react'
import { MessageCircleQuestion, UserPlus } from 'lucide-react'
import { Btn, InlineAlert, Modal, inputCls } from '@/institution/components/primitives'
import { useAsk } from '../api'
import { reason, today } from '../words'
import { PeoplePicker } from './PeoplePicker'

export interface About {
  /** What it is about, as shown on the form. Nothing: the whole deal. */
  label?: string
  stageId?: string
  documentId?: string
  /** What usually needs doing; the person can change it. */
  what?: string
  /** The stage's own deadline (a timestamp), offered as the day to do it by. */
  dueAt?: string | null
}

function Form({ pipelineId, about, question = false, onClose }: { pipelineId: string; about: About; question?: boolean; onClose: () => void }) {
  const id = useId()
  const ask = useAsk(pipelineId)
  const [people, setPeople] = useState<string[]>([])
  const [what, setWhat] = useState(about.what ?? '')
  const [due, setDue] = useState(() => {
    if (!about.dueAt) return ''
    const d = new Date(about.dueAt)
    const iso = new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
    return iso >= today() ? iso : ''
  })
  const [error, setError] = useState<string | null>(null)

  const send = () => {
    if (!people.length) return setError('Pick at least one person.')
    if (!what.trim()) return setError(question ? 'Write your question.' : 'Say what needs doing.')
    setError(null)
    ask.mutate({ people, what: what.trim(), due_on: due || undefined, stage_id: about.stageId, document_id: about.documentId, question: question || undefined },
      { onSuccess: onClose, onError: (e) => setError(reason(e)) })
  }

  return (
    <div className="space-y-4">
      {about.label && <p className="text-[14px] text-muted">About <span className="font-semibold text-ink">{about.label}</span></p>}
      <PeoplePicker label="Who" value={people} onChange={setPeople} />
      <div>
        <label htmlFor={`${id}w`} className="block text-[13px] font-semibold text-ink mb-1.5">{question ? 'Your question' : 'What needs doing'}</label>
        <textarea id={`${id}w`} rows={3} maxLength={500} value={what} onChange={(e) => setWhat(e.target.value)} className={`${inputCls} resize-none`}
          placeholder={question ? 'For example: is this salary letter enough for you?' : 'For example: call the client and ask for the missing payslip'} />
      </div>
      <div>
        <label htmlFor={`${id}d`} className="block text-[13px] font-semibold text-ink mb-1.5">By when <span className="font-normal text-muted">(optional)</span></label>
        <input id={`${id}d`} type="date" min={today()} value={due} onChange={(e) => setDue(e.target.value)} className={`${inputCls} max-w-48`} />
      </div>
      {question && <p className="text-[13px] text-muted">They get a notice and an email, and you can reply to each other. The step stays with who has it. To ask the client, use Messages.</p>}
      {error && <InlineAlert variant="error">{error}</InlineAlert>}
      <div className="flex justify-end gap-2">
        <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
        <Btn loading={ask.isPending} onClick={send}>{question ? 'Ask' : people.length > 1 ? `Assign to ${people.length} people` : 'Assign'}</Btn>
      </div>
    </div>
  )
}

export function AssignTask({ pipelineId, about = {}, label = 'Assign', variant = 'ghost' }: {
  pipelineId: string; about?: About; label?: string; variant?: 'ghost' | 'secondary'
}) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <>
      <Btn size="sm" variant={variant} icon={UserPlus} onClick={() => setOpen(true)}>{label}</Btn>
      <Modal open={open} onClose={close} title="Assign a task"><Form pipelineId={pipelineId} about={about} onClose={close} /></Modal>
    </>
  )
}

/** A question to a colleague: replies go back and forth, and the step says whose answer it waits for. */
export function AskQuestion({ pipelineId, about = {}, label = 'Ask for clarification' }: { pipelineId: string; about?: About; label?: string }) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <>
      <Btn size="sm" variant="ghost" icon={MessageCircleQuestion} onClick={() => setOpen(true)}>{label}</Btn>
      <Modal open={open} onClose={close} title="Ask for clarification"><Form question pipelineId={pipelineId} about={about} onClose={close} /></Modal>
    </>
  )
}
