/** One offer (/bids/:bidId): where it stands, what the client sees, and everything that happened. */
import { PageFrame } from '@/shared/components/PageFrame'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Btn, ConfirmModal, InlineAlert, SkeletonCard } from '@/institution/components/primitives'
import { useWithdrawBid } from '@/institution/hooks/useInstitution'
import { useModuleAccess } from '@/shared/hooks/useModuleAccess'
import { formatRate } from '@/shared/lib/format'
import { AnswerClient } from '../components/AnswerClient'
import { ClientIdentity } from '../components/ClientIdentity'
import { ClientView } from '../components/ClientView'
import { WHY_LOST, answerDay, dateTime, money, timeLeft, useBid, type BidDetail as Detail, type TimelineItem } from '../lib/bids'

const WAITING = {
  'bid.submit': 'This offer is waiting for a second person.', 'bid.improve': 'Better terms are waiting for a second person. The client still has the current offer.',
  'bid.withdraw': 'A withdrawal is waiting for a second person. The client can still accept until then.',
} as const

function Standing({ b }: { b: Detail }) {
  if (b.status === 'accepted') {
    if (b.answer_due_at && !b.answer) {
      const late = new Date(b.answer_due_at).getTime() < Date.now()
      return <InlineAlert variant="warning">The client accepted. {late ? 'Your answer was due by' : 'Answer by'} <strong className="font-semibold">{answerDay(b.answer_due_at)}</strong>. {late ? 'The client has been told, and can take another offer.' : 'The client sees this date.'}</InlineAlert>
    }
    if (b.money === 'not_yet') return <InlineAlert variant="warning">The client says the money hasn’t arrived. Tell them when to expect it.</InlineAlert>
    if (b.money === 'different') return <InlineAlert variant="warning">The client says they received {money(b.money_amount, b.currency)}. Check it against your offer.</InlineAlert>
    return <InlineAlert variant="success">{b.money === 'arrived' ? 'The client says the money arrived.' : b.answer ? 'The client accepted this offer, and you said yes.' : 'The client accepted this offer.'}</InlineAlert>
  }
  if (b.on_hold) return <InlineAlert variant="info"><strong className="font-semibold">On hold.</strong> The client accepted another offer and waits for that bank’s answer. If it says no, they can take yours until {b.accept_by ? dateTime(b.accept_by) : 'it ends'}.</InlineAlert>
  if (b.closed_reason) {
    const why = WHY_LOST[b.closed_reason]
    return <InlineAlert variant="info"><strong className="font-semibold">{why.short}.</strong> {why.help}{b.withdraw_reason ? ` Reason given: ${b.withdraw_reason}` : ''}</InlineAlert>
  }
  const t = timeLeft(b.accept_by)
  return <InlineAlert variant={t.urgent ? 'warning' : 'info'}>Live. The client can accept until {b.accept_by ? dateTime(b.accept_by) : 'the request ends'} ({t.text}).</InlineAlert>
}

const DOT: Record<string, string> = { approved: 'bg-good', won: 'bg-good', rejected: 'bg-bad', lost: 'bg-bad', expired: 'bg-warn', waiting: 'bg-warn' }
function Timeline({ items }: { items: TimelineItem[] }) {
  return (
    <ol className="relative border-l border-ink/10 ml-1.5 space-y-4">
      {items.map((i, n) => (
        <li key={n} className="pl-5 relative">
          <span className={`absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full ring-2 ring-white ${DOT[i.kind] ?? 'bg-ficium'}`} aria-hidden />
          <div className="text-[13.5px] font-semibold text-ink">{i.text}</div>
          {i.at && <div className="text-[13px] text-muted">{dateTime(i.at)}</div>}
          {i.note && <div className="text-[12.5px] text-ink/75 mt-0.5">{i.note}</div>}
          {i.kind === 'bid.improve' && i.changes && (
            <ul className="mt-1 text-[12.5px] text-ink/75">
              {i.changes.filter((c) => c.before !== null && c.before !== c.after).map((c) => <li key={c.field}>{c.field}: {c.before} → {c.after}</li>)}
            </ul>
          )}
        </li>
      ))}
    </ol>
  )
}

export default function BidDetail() {
  const { bidId } = useParams()
  const navigate = useNavigate()
  const { data: b, isLoading, error } = useBid(bidId)
  const { allowed: canOpenDeal } = useModuleAccess('inst:pipeline')
  const withdraw = useWithdrawBid()
  const [asking, setAsking] = useState(false)
  const [reason, setReason] = useState('')

  return (
    <PageFrame>
      <Link to="/bids" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted hover:text-ink mb-3"><ArrowLeft className="w-4 h-4" aria-hidden /> Bids</Link>
      {isLoading && <SkeletonCard />}
      {error && <InlineAlert variant="error">{error.message}</InlineAlert>}
      {b && (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <h1 className="font-display font-bold text-[24px] text-ink">{b.product_label}</h1>
              <p className="text-[13.5px] text-muted mt-1">
                {b.client_name ?? `Client ${b.consumer_ref}`} asked for {money(b.requested_amount, b.currency)} over {b.requested_term_months} months
              </p>
              {b.section_name && <p className="text-[13.5px] text-muted mt-0.5">{b.section_name}{b.looked_after_by && `, looked after by ${b.looked_after_by}`}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              {b.pipeline_id && canOpenDeal && <Btn onClick={() => navigate(`/deals/${b.pipeline_id}`)}>Open the deal</Btn>}
              {b.can.improve && !b.waiting && <Btn onClick={() => navigate(`/bids/${b.id}/improve`)}>Improve offer</Btn>}
              {b.can.withdraw && !b.waiting && <Btn variant="secondary" onClick={() => setAsking(true)}>Withdraw</Btn>}
            </div>
          </div>
          <div className="space-y-3 mb-5">
            <Standing b={b} />
            {b.waiting && <InlineAlert variant="warning">{WAITING[b.waiting]}</InlineAlert>}
            {withdraw.isError && <InlineAlert variant="error" onDismiss={withdraw.reset}>{withdraw.error.message}</InlineAlert>}
          </div>
          <div className="grid lg:grid-cols-2 gap-5 items-start">
            <div className="space-y-5">
              {b.can.answer && <AnswerClient bid={b} />}
              <section className="bg-white rounded-xl border border-line p-5">
                <h2 className="text-[13px] font-bold text-ink mb-3">What the client sees</h2>
                <ClientView terms={b.fee_structure} rate={b.rate} rateType={b.rate_type} amount={b.amount_offered} term={b.term_months}
                            pricing={b.pricing} currency={b.currency} acceptBy={b.accept_by} conditions={b.conditions_text}
                            asked={Number(b.requested_amount)} counterReason={b.counter_reason}
                            lender={b.disclosure === 'anonymous' ? 'Anonymous institution (your name shows when they accept)' : undefined} />
                {b.allocations.length > 0 && (
                  <ul className="mt-3 pt-3 border-t border-ink/6 text-[13px] space-y-1">
                    {b.allocations.map((a) => <li key={a.product_label} className="flex justify-between gap-3"><span className="text-muted">{a.product_label}</span><span className="font-semibold">{money(a.amount_offered, b.currency)}{a.rate != null ? ` at ${formatRate(a.rate)}` : ''}</span></li>)}
                  </ul>
                )}
                {b.benefits.length > 0 && (
                  <ul className="mt-3 pt-3 border-t border-ink/6 text-[13px] space-y-1">
                    {b.benefits.map((x) => <li key={x.title}>{x.title}{x.value_display ? `: ${x.value_display}` : ''}{x.is_guaranteed ? ' (guaranteed)' : ''}</li>)}
                  </ul>
                )}
              </section>
              <ClientIdentity bid={b} />
            </div>
            <section className="bg-white rounded-xl border border-line p-5">
              <h2 className="text-[13px] font-bold text-ink mb-4">History</h2>
              <Timeline items={b.timeline} />
            </section>
          </div>
          <ConfirmModal open={asking} onClose={() => { setAsking(false); setReason('') }}
            onConfirm={() => withdraw.mutate({ bidId: b.id, reason: reason.trim() }, { onSettled: () => { setAsking(false); setReason('') } })}
            title="Withdraw this offer?" description="The client stops seeing it, and your bank can’t bid on this request again. To change the terms, improve the offer instead."
            confirmLabel="Withdraw offer" variant="warning" notePlaceholder="Reason (required)" noteRequired
            note={reason} onNoteChange={setReason} isPending={withdraw.isPending} />
        </>
      )}
    </PageFrame>
  )
}
