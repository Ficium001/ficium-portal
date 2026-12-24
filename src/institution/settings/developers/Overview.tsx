/**
 * API overview (Setup › Developers): are the bank's calls working, and what to do about those that are not.
 * Every number opens the calls or events behind it.
 */
import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CheckCircle, ChevronRight, Circle, ExternalLink, TriangleAlert } from 'lucide-react'
import { useApiKeys, useWebhooks } from '@/institution/hooks/useInstitution'
import type { ApiKey, InstitutionWebhook } from '@/institution/types/institution'
import { FilterPills, Figures, InlineAlert, SkeletonCard } from '@/institution/components/primitives'
import { formatDistanceToNow } from '@/institution/lib/utils'
import { API_URL } from '@/shared/lib/portalApi'
import { locale } from '@/shared/lib/market'
import { useSetAlert, useUsage, type Alert, type Period, type Tally } from './api'
import { CallsChart } from './CallsChart'
import { Code, Words, count, page } from './parts'

const PERIODS: { key: Period; label: string }[] = [{ key: 'day', label: '24 hours' }, { key: 'week', label: '7 days' }, { key: 'month', label: '30 days' }]
const DAY_MS = 86_400_000

const share = (t: Tally) => {
  const p = t.calls === 0 ? 0 : (t.failed / t.calls) * 100
  return `${p > 0 && p < 1 ? 'under 1' : Math.round(p)} %`
}
/** 95 of 100 calls were answered within this. The slowest group has no upper end. */
const within = (ms: number | null) => ms === null ? '—' : ms > 5000 ? 'over 5 s' : ms >= 1000 ? `${ms / 1000} s` : `${ms} ms`

function Section({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="mt-10">
      <h2 className="font-display text-[17px] font-bold text-ink">{title}</h2>
      {note && <p className="text-[13.5px] text-muted mt-0.5">{note}</p>}
      {children}
    </section>
  )
}

// ─── What needs somebody ──────────────────────────────────────────────────────

interface Need { text: string; to: string; link: string }

export function needs(alert: Alert, keys: ApiKey[], hooks: InstitutionWebhook[], now = Date.now()): Need[] {
  const list: Need[] = []
  if (alert.failing_since) list.push({ text: `Your API calls are failing. It started ${formatDistanceToNow(alert.failing_since)}.`, to: page('api-calls', { result: 'failed' }), link: 'See the failed calls' })
  for (const h of hooks) {
    if (h.status === 'failing') list.push({ text: `“${h.label}” is not taking events. ${count(h.waiting, 'event')} waiting.`, to: page('events', { endpoint: h.id, state: 'waiting' }), link: 'See what it answers' })
    if (h.status === 'paused' && h.paused_reason === 'failing') list.push({ text: `“${h.label}” was switched off after three days without an answer.`, to: page('webhooks'), link: 'Go to Webhooks' })
    if (h.not_delivered > 0) list.push({ text: `${count(h.not_delivered, 'event')} did not reach “${h.label}”.`, to: page('events', { endpoint: h.id, state: 'not_delivered' }), link: h.not_delivered === 1 ? 'See it' : 'See them' })
  }
  for (const k of keys) {
    const left = Math.ceil((new Date(k.expires_at).getTime() - now) / DAY_MS)
    if (k.status === 'active' && !k.replaced_by && left <= 30) list.push({ text: `The key “${k.label}” stops in ${count(left, 'day')}.`, to: page('api-keys'), link: 'Replace it' })
  }
  return list
}

// ─── First steps ──────────────────────────────────────────────────────────────

const FIRST_CALL = `curl "${API_URL}/v1/requests" \\\n  -H "Authorization: Bearer $FICIUM_KEY"`

function Step({ done, title, children }: { done: boolean; title: string; children?: ReactNode }) {
  return (
    <li className="flex gap-3">
      {done ? <CheckCircle className="w-5 h-5 shrink-0 text-emerald-600" aria-label="Done" /> : <Circle className="w-5 h-5 shrink-0 text-ink/25" aria-label="To do" />}
      <div className="min-w-0 flex-1">
        <p className={`text-[14px] font-semibold ${done ? 'text-muted' : 'text-ink'}`}>{title}</p>
        {!done && <div className="mt-1 text-[13.5px] text-muted">{children}</div>}
      </div>
    </li>
  )
}
const go = 'font-semibold text-ficium hover:underline'

function FirstSteps({ keys, hooks }: { keys: ApiKey[]; hooks: InstitutionWebhook[] }) {
  const works = keys.some((k) => k.status === 'active')
  return (
    <section aria-label="First steps" className="mb-8 rounded-xl border border-line p-5 sm:p-6">
      <h2 className="font-display text-[17px] font-bold text-ink">Connect your first system</h2>
      <ol className="mt-4 space-y-4">
        <Step done={works || keys.some((k) => k.status === 'pending')} title="Create an API key"><Link to={page('api-keys')} className={go}>Go to API keys</Link></Step>
        <Step done={works} title="Have another administrator approve it">They find it in <Link to="/inbox?section=internal" className={go}>Approvals</Link>. Until then the key does not work.</Step>
        <Step done={keys.some((k) => k.last_used_at)} title="Make the first call"><Code title="With the key in FICIUM_KEY">{FIRST_CALL}</Code></Step>
        <Step done={hooks.length > 0} title="Be told when something happens">Add your system's address under <Link to={page('webhooks')} className={go}>Webhooks</Link>, so it does not have to ask.</Step>
      </ol>
    </section>
  )
}

// ─── What the calls add up to ─────────────────────────────────────────────────

const number = (n: number) => n.toLocaleString(locale())

/** Most first. A row opens its calls. */
function Breakdown({ rows }: { rows: (Tally & { id: string; name: ReactNode; to: string })[] }) {
  return (
    <>
    <div className="hidden sm:flex justify-end gap-x-6 pr-10 mt-3 pb-1.5 text-[13px] text-muted text-right" aria-hidden><span className="w-24">Calls</span><span className="w-32">Failed</span><span className="w-28">95 of 100 within</span></div>
    <ul className="mt-3 sm:mt-0 border-t border-line">
      {rows.map((r) => (
        <li key={r.id} className="border-b border-line">
          <Link to={r.to} className="flex flex-wrap items-center gap-x-6 gap-y-1 py-3 text-[14px] text-ink hover:bg-rail focus-visible:outline-2 focus-visible:outline-ficium">
            <span className="w-full sm:w-auto sm:flex-1 min-w-0 font-semibold">{r.name}</span>
            <span className="sm:w-24 sm:text-right tabular-nums">{number(r.calls)}<span className="sm:sr-only"> {r.calls === 1 ? 'call' : 'calls'}</span></span>
            <span className={`sm:w-32 sm:text-right tabular-nums ${r.failed ? 'text-red-700' : 'text-muted'}`}>{r.failed ? `${number(r.failed)} failed, ${share(r)}` : 'None failed'}</span>
            <span className="sm:w-28 sm:text-right tabular-nums text-muted"><span className="sm:sr-only">95 of 100 within </span>{within(r.p95_ms)}</span>
            <ChevronRight className="hidden sm:block w-4 h-4 text-muted" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
    </>
  )
}

const LIMITS = [10, 25, 50, 75, 100]

function AlertSetting({ alert }: { alert: Alert }) {
  const save = useSetAlert()
  const options = LIMITS.includes(alert.percent) ? LIMITS : [...LIMITS, alert.percent].sort((a, b) => a - b)
  return (
    <Section title="Tell us when calls fail" note={<>By email and in the portal, to every administrator. Counted over ten minutes, or an hour if you call seldom. <code className="font-mono">not_found</code> and <code className="font-mono">conflict</code> do not count.</>}>
      <label className="mt-3 inline-flex flex-wrap items-center gap-2 text-[14px]">When this share fails
        <select value={alert.enabled ? alert.percent : 'off'} disabled={save.isPending} className="h-9 px-2.5 rounded-lg border border-line bg-white font-semibold"
          onChange={(e) => save.mutate(e.target.value === 'off' ? { enabled: false, percent: alert.percent } : { enabled: true, percent: Number(e.target.value) })}>
          {options.map((n) => <option key={n} value={n}>{n === 100 ? '100 %, all of them' : `${n} % or more`}</option>)}
          <option value="off">Never</option>
        </select>
        {save.isSuccess && <span role="status" className="text-[13px] text-emerald-700">Saved</span>}
      </label>
      {save.error && <div className="mt-2"><InlineAlert variant="error">{save.error.message}</InlineAlert></div>}
    </Section>
  )
}

export function Overview() {
  const [period, setPeriod] = useState<Period>('day')
  const navigate = useNavigate()
  const { data: usage, error, isPlaceholderData } = useUsage(period)
  const keys = useApiKeys(), hooks = useWebhooks()
  if (error) return <InlineAlert variant="error">{error.message}</InlineAlert>
  if (!usage || !keys.data || !hooks.data) return <SkeletonCard />

  const waiting = hooks.data.reduce((n, h) => n + h.waiting, 0), lost = hooks.data.reduce((n, h) => n + h.not_delivered, 0)
  // What a link from here shows: the same time as the graph.
  const since = usage.bars[0]!.at
  const calls = (filters: Record<string, string>) => page('api-calls', { ...filters, since })
  const attention = needs(usage.alert, keys.data, hooks.data)

  return (
    <div>
      {!keys.data.some((k) => k.last_used_at) && <FirstSteps keys={keys.data} hooks={hooks.data} />}
      {attention.length > 0 && (
        <ul aria-label="Needs attention" className="mb-6 rounded-xl border border-amber-200 bg-amber-50 divide-y divide-amber-200">
          {attention.map((n) => (
            <li key={n.text} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-[14px]">
              <TriangleAlert className="w-4 h-4 text-amber-600 shrink-0" aria-hidden /><span className="flex-1 min-w-52">{n.text}</span>
              <Link to={n.to} className="font-semibold text-amber-900 underline underline-offset-2">{n.link}</Link>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <FilterPills options={PERIODS} value={period} onChange={setPeriod} />
        <a href={`${API_URL}/v1/docs`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-ficium hover:underline">API reference <ExternalLink className="w-3.5 h-3.5" aria-hidden /></a>
      </div>
      <div className={isPlaceholderData ? 'opacity-50' : ''}>
        <Figures items={[
          { label: 'Calls', value: number(usage.calls), href: calls({}) },
          { label: 'Failed', value: number(usage.failed), sub: usage.calls > 0 ? `${share(usage)} of all` : undefined, href: calls({ result: 'failed' }), alert: usage.failed > 0 && usage.alert.failing_since !== null },
          { label: '95 of 100 answered within', value: within(usage.p95_ms) },
          { label: 'Events', value: lost > 0 ? number(lost) : waiting > 0 ? number(waiting) : 'All sent', sub: lost > 0 ? 'not delivered' : waiting > 0 ? 'on their way' : undefined, href: page('events', lost > 0 ? { state: 'not_delivered' } : {}), alert: lost > 0 },
        ]} />
        {usage.calls === 0 ? <p className="py-12 text-center text-[14px] text-muted">No calls in this time.</p>
          : <CallsChart usage={usage} onPick={(from, until) => navigate(page('api-calls', { since: from, until }))} />}

        {usage.errors.length > 0 && (
          <Section title="What fails">
            <ul className="mt-3 border-t border-line">
              {usage.errors.map((e) => (
                <li key={e.error} className="border-b border-line">
                  <Link to={calls({ error: e.error })} className="flex items-center gap-4 py-3 text-[14px] text-ink hover:bg-rail focus-visible:outline-2 focus-visible:outline-ficium">
                    <strong className="w-8 sm:w-14 text-right tabular-nums shrink-0">{number(e.calls)}</strong>
                    <span className="min-w-0 flex-1"><code className="font-mono text-[13px] font-semibold">{e.error}</code> <span>{e.means}</span>{e.fix && <span className="block text-[13.5px] text-muted"><Words>{e.fix}</Words></span>}</span>
                    <ChevronRight className="w-4 h-4 text-muted shrink-0" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}
        {usage.operations.length > 0 && (
          <Section title="Which calls">
            <Breakdown rows={usage.operations.map((o) => ({ ...o, id: o.operation, to: calls({ operation: o.operation || 'unknown' }),
              name: <>{o.title}{o.path && <code className="block font-mono text-[12.5px] font-normal text-muted break-all">{o.method} {o.path}</code>}</> }))} />
          </Section>
        )}
        {usage.keys.length > 1 && (
          <Section title="Which keys">
            <Breakdown rows={usage.keys.map((k) => ({ ...k, id: k.api_key_id, to: calls({ key: k.api_key_id }),
              name: <>{k.label}<code className="block font-mono text-[12.5px] font-normal text-muted">{k.key_prefix}…</code></> }))} />
          </Section>
        )}
      </div>
      <AlertSetting alert={usage.alert} />
    </div>
  )
}
