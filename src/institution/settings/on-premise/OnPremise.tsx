/**
 * On-premise (Setup › Developers), for a bank that keeps its clients' details in its own database. It runs
 * Ficium's connector beside that database; here it is connected, watched and stopped (portal-api core/onprem).
 *
 * One administrator makes a code, the connector uses it on the bank's machine, and a second administrator
 * approves the connector after comparing its fingerprint. Whoever holds the code alone gets nothing.
 */
import { useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Database, ExternalLink } from 'lucide-react'
import { Btn, ConfirmModal, EmptyState, Fold, InlineAlert, SkeletonCard, StatusBadge } from '@/institution/components/primitives'
import { Code, Details, count, when } from '@/institution/settings/developers/parts'
import { API_URL, portalApi } from '@/shared/lib/portalApi'
import { formatDistanceToNow } from '@/shared/lib/format'
import { locale } from '@/shared/lib/market'
import { poll30s } from '@/shared/lib/polling'

export interface Connector {
  id: string; name: string; status: 'pending' | 'active' | 'replaced' | 'stopped' | 'rejected'; fingerprint: string
  version: string | null; database: string | null; created_at: string; approved_at: string | null; ended_at: string | null
  requested_by: string | null; approved_by: string | null; ended_by: string | null; rejection_note: string | null
  last_seen_at: string | null; online: boolean
  /** What is on its way to the bank's database, what it would not take, and why. */
  waiting: number; refused: number; waiting_since: string | null; problem: string | null
}
interface Status { on_premise: boolean; available: boolean; latest_version: string; connectors: Connector[] }
interface NewCode { code: string; expires_at: string }
interface Tested { ok: boolean; problem: string | null; database?: string; version?: string; ms?: number }

const KEY = ['on-premise'] as const
const GUIDE = `${API_URL}/v1/docs/on-premise`
const time = (iso: string) => new Date(iso).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })

const Guide = ({ children }: { children: ReactNode }) => (
  <a href={GUIDE} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-ficium hover:underline">
    {children} <ExternalLink className="w-3 h-3" aria-hidden />
  </a>
)

/** What is happening with the connector in use, before any detail of it. */
function Health({ c }: { c: Connector }) {
  return (
    <>
      {!c.last_seen_at && (
        <InlineAlert><strong>It is approved. Start it now</strong> with <code className="font-mono">docker compose up -d</code>. This page says when Ficium hears from it.</InlineAlert>
      )}
      {c.last_seen_at && !c.online && (
        <InlineAlert variant="error">
          <strong>Ficium last heard from it {formatDistanceToNow(c.last_seen_at)}.</strong> Until it is back, client details and documents are missing in the portal and
          clients cannot open their documents. What is new waits at Ficium, sealed, and arrives by itself. Check that the machine runs
          and can reach Ficium.
        </InlineAlert>
      )}
      {c.refused > 0 && <InlineAlert variant="error"><strong>{count(c.refused, 'item')} could not be stored in your database.</strong> {c.problem}</InlineAlert>}
      {c.waiting > 0 && (
        <InlineAlert variant={c.problem ? 'warning' : 'info'}>
          {count(c.waiting, 'item')} on the way to your database{c.waiting_since && `, the oldest from ${formatDistanceToNow(c.waiting_since)}`}. {c.problem && c.refused === 0 && c.problem}
        </InlineAlert>
      )}
    </>
  )
}

function InUse({ c, latest, onReplace, onStop }: { c: Connector; latest: string; onReplace: () => void; onStop: () => void }) {
  const test = useMutation({ mutationFn: () => portalApi.post<Tested>('/on-premise/test', {}) })
  return (
    <article aria-label={c.name} className="bg-white rounded-xl border border-line p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-display font-bold text-[16px] text-ink wrap-break-word">{c.name}</h2>
        {c.last_seen_at ? <StatusBadge status={c.online ? 'active' : 'failed'} label={c.online ? 'Connected' : 'Not reachable'} />
          : <StatusBadge status="pending" label="Not started yet" />}
      </div>
      <Health c={c} />
      <Details rows={[
        ['Your database', c.database],
        ['Connector', c.version && <>Version {c.version}{c.version !== latest && <>. <Guide>Version {latest} is out</Guide></>}</>],
        ['Last heard', c.last_seen_at && when(c.last_seen_at)],
        ['Fingerprint', <code key="f" className="font-mono text-[13px] break-all">{c.fingerprint}</code>],
        ['Connected', c.approved_at && `${when(c.approved_at)}, asked by ${c.requested_by ?? 'an administrator'}, approved by ${c.approved_by ?? 'another'}`],
      ]} />
      {test.data && (test.data.ok
        ? <InlineAlert variant="success">It answered in {test.data.ms} ms. {test.data.database} is there and the tables are in order.</InlineAlert>
        : <InlineAlert variant="error">{test.data.problem}</InlineAlert>)}
      {test.error && <InlineAlert variant="error">{test.error.message}</InlineAlert>}
      <div className="flex flex-wrap gap-2">
        <Btn size="sm" loading={test.isPending} onClick={() => test.mutate()}>Test it</Btn>
        <Btn size="sm" variant="secondary" onClick={onReplace}>Replace it</Btn>
        <Btn size="sm" variant="secondary" onClick={onStop}>Stop it</Btn>
      </div>
    </article>
  )
}

function Asked({ c, onWithdraw }: { c: Connector; onWithdraw: () => void }) {
  return (
    <article aria-label={c.name} className="bg-white rounded-xl border border-line p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-display font-bold text-[16px] text-ink wrap-break-word">{c.name}</h2>
        <StatusBadge status="pending" label="Waiting for approval" />
      </div>
      <Details rows={[
        ['Fingerprint', <code key="f" className="font-mono text-[13px] break-all">{c.fingerprint}</code>],
        ['Your database', c.database],
        ['Asked', `${when(c.created_at)}, with a code from ${c.requested_by ?? 'an administrator'}`],
      ]} />
      <p className="text-[13.5px] text-ink max-w-[68ch]">
        Another administrator compares the fingerprint with the one on the connector’s own screen and approves it
        in <Link to="/inbox?section=internal" className="font-semibold text-ficium hover:underline">Approvals</Link>. It gets nothing before that.
      </p>
      <Btn size="sm" variant="secondary" onClick={onWithdraw}>Withdraw</Btn>
    </article>
  )
}

function OneTimeCode({ code, onNew, busy }: { code: NewCode; onNew: () => void; busy: boolean }) {
  const over = new Date(code.expires_at).getTime() < Date.now()
  return (
    <section aria-label="Your code" className="bg-white rounded-xl border border-line p-5 space-y-3">
      {over ? <p className="text-[13.5px] text-ink">The code has ended without being used.</p> : (
        <>
          <Code title="Run this on the connector’s machine">{`docker compose run --rm connector enrol ${code.code}`}</Code>
          <p className="text-[13.5px] text-muted">It works once, until {time(code.expires_at)}. The connector shows up here as soon as it has used it.</p>
        </>
      )}
      <Btn size="sm" variant="secondary" loading={busy} onClick={onNew}>Make another code</Btn>
    </section>
  )
}

const Li = ({ children }: { children: ReactNode }) => <li className="py-1">{children}</li>

function KeptWhere() {
  return (
    <Fold title="What is kept where">
      <div className="grid gap-6 sm:grid-cols-2 text-[13.5px] text-ink">
        <div>
          <h3 className="font-semibold">Only in your database</h3>
          <ul className="mt-1 text-muted">
            <Li>Who the client is: name, contacts, birth date, ID number</Li>
            <Li>Every document, letter, contract and signed copy</Li>
            <Li>What your staff write about a client: notes, reasons, tasks, credit conditions</Li>
            <Li>Who opened which client, and when</Li>
          </ul>
        </div>
        <div>
          <h3 className="font-semibold">At Ficium</h3>
          <ul className="mt-1 text-muted">
            <Li>Requests and offers, deal numbers, amounts, stages and dates</Li>
            <Li>Your set-up, your staff and your letter templates</Li>
            <Li>What you write to a client: chat, and why a document was sent back</Li>
            <Li>The client’s own Ficium account</Li>
          </ul>
        </div>
      </div>
    </Fold>
  )
}

const ENDED: Partial<Record<Connector['status'], string>> = { replaced: 'Replaced', stopped: 'Stopped', rejected: 'Not approved' }

function Earlier({ connectors }: { connectors: Connector[] }) {
  if (connectors.length === 0) return null
  return (
    <Fold title="No longer in use" note={connectors.length}>
      <ul className="divide-y divide-line text-[13.5px]">
        {connectors.map((c) => (
          <li key={c.id} className="py-2.5">
            <span className="font-semibold text-ink">{c.name}</span> <code className="font-mono text-[13px] text-muted">{c.fingerprint}</code>
            <span className="block text-muted">
              {ENDED[c.status]} {c.ended_at && when(c.ended_at)}{c.ended_by && ` by ${c.ended_by}`}{c.rejection_note && `: ${c.rejection_note}`}
            </span>
          </li>
        ))}
      </ul>
    </Fold>
  )
}

export function OnPremise() {
  const qc = useQueryClient()
  // The code, and the connectors that were there when it was made: another one means that it was used.
  const [code, setCode] = useState<(NewCode & { known: string[] }) | null>(null)
  const [stopping, setStopping] = useState<Connector | null>(null)
  const { data, error, isLoading } = useQuery<Status>({
    queryKey: KEY, queryFn: () => portalApi.get<Status>('/on-premise'), refetchInterval: code ? 5_000 : poll30s, staleTime: 0,
  })
  const make = useMutation({
    mutationFn: () => portalApi.post<NewCode>('/on-premise/code', {}),
    onSuccess: (made) => setCode({ ...made, known: (data?.connectors ?? []).map((c) => c.id) }),
  })
  const stop = useMutation({
    mutationFn: (id: string) => portalApi.post(`/on-premise/connectors/${id}/stop`, {}),
    onSuccess: () => { setStopping(null); void qc.invalidateQueries({ queryKey: KEY }) },
  })

  if (isLoading) return <SkeletonCard />
  if (!data) return <InlineAlert variant="error">{error?.message ?? 'This page could not be loaded.'}</InlineAlert>
  if (!data.on_premise) return <EmptyState icon={Database} title="Ficium keeps your bank’s data" description="Your bank can keep its clients’ details and documents in its own database instead. Ask your Ficium account manager." />
  if (!data.available) return <EmptyState icon={Database} title="Not ready yet" description="Ficium is still setting this up. Your account manager tells you when to start." />

  const { connectors } = data
  const inUse = connectors.find((c) => c.status === 'active')
  const asked = connectors.filter((c) => c.status === 'pending')
  const collecting = connectors.filter((c) => c.status === 'replaced' && c.waiting > 0)
  const earlier = connectors.filter((c) => c !== inUse && !asked.includes(c) && !collecting.includes(c))
  const unused = code && !connectors.some((c) => !code.known.includes(c.id)) ? code : null
  const newCode = () => make.mutate()
  const withdraws = stopping?.status === 'pending'

  return (
    <div className="space-y-5">
      {inUse && <InUse c={inUse} latest={data.latest_version} onReplace={newCode} onStop={() => { stop.reset(); setStopping(inUse) }} />}
      {collecting.map((c) => (
        <InlineAlert key={c.id} variant="warning">
          <strong>Keep {c.name} running.</strong> It was replaced, but {count(c.waiting, 'item')} sealed for it can be opened by nobody else.
          This message goes away once it has collected them.
        </InlineAlert>
      ))}
      {asked.map((c) => <Asked key={c.id} c={c} onWithdraw={() => { stop.reset(); setStopping(c) }} />)}

      {make.error && <InlineAlert variant="error">{make.error.message}</InlineAlert>}
      {unused ? (
        <>
          {inUse && (
            <p className="text-[13.5px] text-muted max-w-[72ch]">
              The new connector takes over when it is approved. Keep {inUse.name} running until this page says that it has collected what was meant for it.
            </p>
          )}
          <OneTimeCode code={unused} onNew={newCode} busy={make.isPending} />
        </>
      ) : !inUse && asked.length === 0 && (
        <section aria-label="Connect your database" className="bg-white rounded-xl border border-line p-5 space-y-4">
          <ol className="list-decimal pl-5 space-y-2 text-[14px] text-ink max-w-[72ch]">
            <li>Your IT team installs the connector beside your Oracle, PostgreSQL, SQL Server or MySQL database. <Guide>The guide for them</Guide></li>
            <li>You make a code here, and they give it to the connector.</li>
            <li>Another administrator compares the connector’s fingerprint and approves it.</li>
          </ol>
          <p className="text-[13.5px] text-muted">Your bank can place bids once it is connected. Until then an accepted offer would have nowhere to go.</p>
          <Btn loading={make.isPending} onClick={newCode}>Make a code</Btn>
        </section>
      )}

      <div>
        <KeptWhere />
        <Earlier connectors={earlier} />
      </div>
      {inUse && <p className="text-[13.5px]"><Guide>The guide for your IT team</Guide></p>}

      <ConfirmModal
        open={stopping !== null} onClose={() => setStopping(null)} isPending={stop.isPending}
        title={withdraws ? 'Withdraw this connector?' : `Stop ${stopping?.name}?`}
        description={stop.error?.message ?? (withdraws
          ? 'The approval request is withdrawn too. To connect it later, it needs a new code.'
          : 'Client details and documents disappear from the portal, and your bank cannot bid, until another connector is approved. Nothing is deleted in your database. This cannot be undone.')}
        confirmLabel={withdraws ? 'Withdraw' : 'Stop it'}
        onConfirm={() => stopping && stop.mutate(stopping.id)}
      />
    </div>
  )
}
