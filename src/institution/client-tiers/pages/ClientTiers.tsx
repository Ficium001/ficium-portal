/**
 * Setup › Client tiers — how this bank sorts clients. Until it sets its own tiers it reads Ficium's, A to D.
 * The Marketplace, automatic offers, credit approvals, the deal report and the bank API all read what is set here.
 */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Btn, ConfirmModal, InlineAlert, Modal, SectionHeader } from '@/institution/components/primitives'
import { PageFrame } from '@/shared/components/PageFrame'
import { locale } from '@/shared/lib/market'
import { portalApi } from '@/shared/lib/portalApi'
import { conditionWords, productName, type Policy, type TiersVersion } from '../lib/tiers'
import { TIERS_KEY, useClientTiers } from '../hooks'
import { JointFigures } from '../components/JointFigures'
import { NetWorthRanges } from '../components/NetWorthRanges'
import { TiersEditor } from '../components/TiersEditor'

const day = (s: string) => new Date(s).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })

function PolicyView({ policy }: { policy: Policy }) {
  return (
    <div className="space-y-4">
      {policy.criteria.map((g) => (
        <section key={g.products.join()} aria-label={g.products.map(productName).join(', ')} className="rounded-xl border border-line bg-white p-4">
          <h3 className="text-[14px] font-bold text-ink">{g.products.map(productName).join(', ')}</h3>
          <dl className="mt-2 divide-y divide-line">
            {policy.tiers.filter((t) => g.rules[t.code]).map((t) => (
              <div key={t.code} className="py-2.5 sm:grid sm:grid-cols-[12rem_1fr] sm:gap-4 text-[14px]">
                <dt className="font-semibold text-ink">{t.code}, {t.name}</dt>
                <dd className="text-ink/80">{g.rules[t.code]!.length
                  ? <ul className="space-y-0.5">{g.rules[t.code]!.map((c) => <li key={conditionWords(c)}>{conditionWords(c)}</li>)}</ul>
                  : 'Everyone else'}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  )
}

function History({ onClose }: { onClose: () => void }) {
  const { data, isLoading } = useQuery({ queryKey: [...TIERS_KEY, 'history'], queryFn: () => portalApi.get<TiersVersion[]>('/institution/client-tiers/history') })
  return (
    <Modal open onClose={onClose} title="Client tiers: history" width="max-w-3xl">
      {isLoading ? <p className="text-[13.5px] text-muted">Loading…</p> : !data?.length ? <p className="text-[13.5px] text-muted">No changes yet.</p> : (
        <div className="space-y-2">
          {data.map((v) => (
            <details key={v.version_no} className="rounded-xl border border-line px-4 py-3 text-[13.5px]">
              <summary className="cursor-pointer">
                <span className="font-semibold">Version {v.version_no}</span>{v.is_live ? ', in use' : ''}, from {day(v.live_from)}
                {v.asked_by && <span className="text-muted">. Asked by {v.asked_by}{v.approved_by ? `, approved by ${v.approved_by}` : ''}</span>}
              </summary>
              <div className="mt-3 space-y-3">
                {v.reason && <p>{v.reason}</p>}
                {v.policy ? <PolicyView policy={v.policy} /> : <p>Back to Ficium’s tier, A to D.</p>}
              </div>
            </details>
          ))}
        </div>
      )}
    </Modal>
  )
}

function Content() {
  const qc = useQueryClient()
  const { data, isLoading, isError } = useClientTiers()
  const [editing, setEditing] = useState(false)
  const [open, setOpen] = useState<'history' | 'back' | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const sent = (pending: boolean) => {
    setEditing(false); setOpen(null)
    setDone(pending ? 'Sent. It takes effect when a second person approves it.' : 'Done. Your tiers are in use now.')
  }
  const back = useMutation({
    mutationFn: () => portalApi.put<{ pending: boolean }>('/institution/client-tiers', { policy: null }),
    onSuccess: async (r) => { await qc.invalidateQueries(); sent(r.pending) },
  })

  if (isLoading) return <p className="text-[14px] text-muted">Loading…</p>
  if (isError || !data) return <InlineAlert variant="error">Client tiers could not be loaded. Please retry shortly.</InlineAlert>
  if (editing) return <TiersEditor state={data} start={data.live?.policy ?? data.starter} onClose={() => setEditing(false)} onSent={sent} />

  const { live, pending } = data
  const offers = data.used_by.filter((r) => r.kind === 'automatic_offer'), approvals = data.used_by.filter((r) => r.kind === 'approval'), routing = data.used_by.filter((r) => r.kind === 'routing')
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="text-[14px] text-muted max-w-[68ch]">
          {live ? <>Your tiers, version {live.version_no}, in use since {day(live.live_from)}{live.approved_by && `, approved by ${live.approved_by}`}. Clients never see their tier.</>
            : <>You read Ficium’s tier now, A to D. Set your own, and every request shows which of your tiers the client is in and why. Automatic offers and credit approvals then use the same tiers. Clients never see them.</>}
        </p>
        <div className="flex flex-wrap gap-2">
          {data.ever_set && <Btn size="sm" variant="ghost" onClick={() => setOpen('history')}>History</Btn>}
          {data.can_change && !pending && live && <Btn size="sm" variant="ghost" onClick={() => setOpen('back')}>Use Ficium’s tier</Btn>}
          {data.can_change && !pending && <Btn size="sm" onClick={() => { setDone(null); setEditing(true) }}>{live ? 'Change' : 'Set your own tiers'}</Btn>}
        </div>
      </div>

      {done && !pending && <InlineAlert variant="success" onDismiss={() => setDone(null)}>{done}</InlineAlert>}
      {pending && (
        <InlineAlert variant="warning">
          <p className="font-semibold">A change waits for a second person</p>
          <p className="mt-1">{pending.maker_name ?? 'A colleague'} asked on {day(pending.created_at)}{pending.reason && `: ${pending.reason}`}. Until then nothing changes.{' '}
            <Link to="/inbox?section=internal" className="font-semibold underline">Open approvals</Link></p>
          {pending.effect && <p className="mt-1">{pending.effect}</p>}
        </InlineAlert>
      )}

      {live ? <PolicyView policy={live.policy} /> : (
        <details className="rounded-xl border border-line bg-white p-4">
          <summary className="cursor-pointer text-[14px] font-semibold text-ink">See an example to start from</summary>
          <div className="mt-3"><PolicyView policy={data.starter} /></div>
        </details>
      )}

      {data.used_by.length > 0 && (
        <section aria-label="Rules that name tiers" className="text-[14px]">
          <h3 className="font-bold text-ink">Rules that name tiers</h3>
          <ul className="mt-1.5 space-y-1 text-ink/80">
            {offers.map((r) => <li key={`o${r.name}`}>Automatic offers: {r.name} ({r.tiers.join(', ')}){!r.live && ', not running'}</li>)}
            {routing.map((r) => <li key={`s${r.name}`}>New requests: rule {r.name} ({r.tiers.join(', ')})</li>)}
            {approvals.map((r) => <li key={`a${r.name}`}>Credit approval: {r.name} ({r.tiers.join(', ')})</li>)}
          </ul>
          <p className="mt-1.5 text-[13.5px] text-muted">When you change your tiers, these rules follow the new meaning of each letter. Check them first.</p>
        </section>
      )}

      <NetWorthRanges />
      <JointFigures />

      {open === 'history' && <History onClose={() => setOpen(null)} />}
      {open === 'back' && (
        <ConfirmModal open onClose={() => setOpen(null)} onConfirm={() => back.mutate()} title="Use Ficium’s tier again?" confirmLabel="Send for approval" variant="warning" isPending={back.isPending}
          description={back.isError ? back.error.message : 'Every request goes back to Ficium’s A to D once a second person approves. Offers already made keep the tier they were made under.'} />
      )}
    </div>
  )
}

export default function ClientTiers() {
  return (
    <PageFrame narrow>
      <SectionHeader title="Client tiers" subtitle="How your bank sorts its clients, and who belongs in each tier." />
      <Content />
    </PageFrame>
  )
}
