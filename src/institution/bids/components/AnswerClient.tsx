/** A client accepted this offer: will the bank lend? Said once, with a reason the client reads if not. */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Btn, InlineAlert } from '@/institution/components/primitives'
import { useModuleAccess } from '@/shared/hooks/useModuleAccess'
import { ANSWER_REASONS, useAnswer, type AnswerReason, type BidDetail } from '../lib/bids'

const option = (on: boolean) => `flex gap-3 rounded-lg border p-3.5 cursor-pointer ${on ? 'border-ficium bg-ficium/5' : 'border-line hover:border-ink/25'}`

export function AnswerClient({ bid }: { bid: BidDetail }) {
  const [answer, setAnswer] = useState<'confirmed' | 'declined' | null>(null)
  const [reason, setReason] = useState<AnswerReason | null>(null)
  const { allowed: canChat } = useModuleAccess('inst:marketplace')
  const send = useAnswer(bid.id)
  const ready = answer === 'confirmed' || (answer === 'declined' && reason !== null)
  const who = bid.client_name ?? 'this client'

  return (
    <form className="bg-white rounded-xl border border-line p-5" onSubmit={(e) => {
      e.preventDefault()
      if (answer === 'confirmed') send.mutate({ answer })
      else if (answer && reason) send.mutate({ answer, reason })
    }}>
      <h2 className="font-display text-[18px] font-bold text-ink">Can you lend to {who}?</h2>
      {bid.pipeline_id && <p className="text-[13px] text-muted mt-1">Your credit decision on the deal answers for you. You can also answer here.</p>}
      <fieldset className="mt-4 space-y-2.5">
        <legend className="sr-only">Your answer</legend>
        <label className={option(answer === 'confirmed')}>
          <input type="radio" name="answer" className="mt-1 accent-ficium" checked={answer === 'confirmed'} onChange={() => setAnswer('confirmed')} />
          <span className="text-[13px] text-muted"><strong className="block text-[14px] font-semibold text-ink">Yes, we’ll go ahead</strong>The client’s other offers close, and you arrange the signing.</span>
        </label>
        <label className={option(answer === 'declined')}>
          <input type="radio" name="answer" className="mt-1 accent-ficium" checked={answer === 'declined'} onChange={() => setAnswer('declined')} />
          <span className="text-[13px] text-muted"><strong className="block text-[14px] font-semibold text-ink">No, we can’t</strong>The client can take another offer at once.</span>
        </label>
      </fieldset>
      {answer === 'declined' && (
        <fieldset className="mt-4">
          <legend className="text-[13px] font-semibold text-ink mb-2">Why? The client sees this.</legend>
          {ANSWER_REASONS.map(([value, label]) => (
            <label key={value} className="flex items-center gap-2.5 min-h-9 text-[13.5px] text-ink cursor-pointer">
              <input type="radio" name="reason" className="accent-ficium" checked={reason === value} onChange={() => setReason(value)} />{label}
            </label>
          ))}
          <p className="text-[13px] text-muted mt-2">The client’s details{bid.pipeline_id ? ' close in your portal, and the deal ends,' : ' close in your portal'} once you send this.</p>
        </fieldset>
      )}
      {send.isError && <div className="mt-4"><InlineAlert variant="error" onDismiss={send.reset}>{send.error.message}</InlineAlert></div>}
      <div className="flex flex-wrap items-center gap-3 mt-5">
        <Btn type="submit" disabled={!ready} loading={send.isPending}>Send answer</Btn>
        {canChat && <Link to={`/messages/${bid.request_id}`} className="text-[13px] font-semibold text-ficium hover:underline">Message the client first</Link>}
      </div>
    </form>
  )
}
