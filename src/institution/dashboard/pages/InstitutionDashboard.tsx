/**
 * Dashboard (/dashboard) — what needs this person now, then how the bank is doing.
 *
 * One page for everyone: each part shows only if the person may open the page it leads to,
 * so a dealer sees requests and offers while an administrator sees approvals and activity.
 * Every number comes from the same place as the page behind it (GET /portal/badges and the lists).
 */
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, CircleCheck } from 'lucide-react'
import { MAIN_NAV, NAV_BADGES } from '@/app/registry/nav'
import { useBadgeCounts, type BadgeKey } from '@/app/registry/useBadges'
import { useCounts } from '@/app/registry/useCounts'
import { useAuditEvents, useMarketplace, useMyBids } from '@/institution/hooks/useInstitution'
import { inNoDepartment, useActivePeople } from '@/institution/departments/departments'
import { useLive } from '@/institution/hooks/useLive'
import { EmptyState, Figures, SectionHeader, SkeletonCard, StatusBadge } from '@/institution/components/primitives'
import { PageFrame } from '@/shared/components/PageFrame'
import { useModulesAccess } from '@/shared/hooks/useModuleAccess'
import { getTokenPayload } from '@/shared/lib/ficiumAuth'
import { formatAmount, formatDistanceToNow, formatRate } from '@/shared/lib/format'
import { locale } from '@/shared/lib/market'

const KEYS = ['inst:marketplace', 'inst:bids', 'inst:pipeline', 'inst:booking', 'inst:esign', 'inst:team', 'inst:audit', 'inst:settings', 'inst:products']
const QUEUES = MAIN_NAV.flatMap((g) => g.items).filter((i) => i.path.startsWith('/inbox'))

interface Todo { n: number; text: string; to: string }
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`

function Rows({ title, to, more, empty, children }: { title: string; to: string; more: string; empty: string | null; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <div className="flex items-baseline justify-between gap-4 pb-2.5 border-b border-line">
        <h2 className="text-[16px] font-semibold text-ink">{title}</h2>
        <Link to={to} className="text-[13.5px] font-semibold text-ficium hover:underline">{more}</Link>
      </div>
      {empty ? <p className="py-8 text-[14px] text-muted">{empty}</p> : <ul>{children}</ul>}
    </section>
  )
}
function Line({ to, main, sub, end }: { to: string; main: ReactNode; sub: ReactNode; end: ReactNode }) {
  return (
    <li className="border-b border-line">
      <Link to={to} className="flex items-center justify-between gap-4 py-3 -mx-2 px-2 rounded-lg hover:bg-rail focus-visible:outline-2 focus-visible:outline-ficium">
        <span className="min-w-0"><span className="block text-[14px] font-semibold text-ink truncate">{main}</span><span className="block text-[13px] text-muted truncate">{sub}</span></span>
        <span className="text-right text-[13.5px] shrink-0">{end}</span>
      </Link>
    </li>
  )
}

export default function InstitutionDashboard() {
  const { allowed, isLoading: checking } = useModulesAccess(KEYS)
  const { live } = useLive()
  const can = (k: string) => !!allowed[`inst:${k}`]
  const { data: badges } = useBadgeCounts()
  const queued = useCounts(NAV_BADGES)
  const { data: requests = [], isLoading: loadingRequests } = useMarketplace(undefined, { enabled: can('marketplace') && live === true })
  const { data: bids = [], isLoading: loadingBids } = useMyBids(undefined, { enabled: can('bids') })
  const { data: people = [] } = useActivePeople(can('team'))
  const { data: events = [], isLoading: loadingEvents } = useAuditEvents(8, can('audit') && !can('marketplace'))

  const me = getTokenPayload()
  const first = typeof me?.display_name === 'string' ? me.display_name.trim().split(/[\s.]+/)[0] : ''
  const hour = new Date().getHours()
  const hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const today = new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })

  const count = (k: BadgeKey, module: string) => (can(module) ? badges?.[k] ?? 0 : 0)
  const nowhere = people.filter(inNoDepartment).length
  const todo: Todo[] = [
    ...QUEUES.map((q) => ({ n: queued[q.path] ?? 0, to: q.path, text: `${many(queued[q.path] ?? 0, 'request waits', 'requests wait')} for a second person in ${q.label}` })),
    { n: count('my_tasks', 'pipeline'), to: '/tasks', text: `${many(count('my_tasks', 'pipeline'), 'task is', 'tasks are')} with you` },
    { n: count('client_messages', 'marketplace'), to: '/messages', text: `${many(count('client_messages', 'marketplace'), 'client is', 'clients are')} waiting for an answer` },
    { n: count('awaiting_signature', 'esign'), to: '/deals', text: `${many(count('awaiting_signature', 'esign'), 'document waits', 'documents wait')} for a signature` },
    { n: count('awaiting_booking', 'booking'), to: '/deals', text: `${many(count('awaiting_booking', 'booking'), 'finished deal is', 'finished deals are')} not booked in your core system yet` },
    { n: nowhere, to: '/setup?section=team&tab=people', text: `${many(nowhere, 'person is', 'people are')} in no department, so they can't open anything` },
  ].filter((t) => t.n > 0)

  const open = requests.filter((r) => r.status === 'open' || r.status === 'bidding')
  const newest = [...open].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5)
  const won = bids.filter((b) => b.status === 'accepted').length
  // Offers clients decided on or let run out; not live ones, nor ones the bank withdrew.
  const decided = won + bids.filter((b) => b.status === 'rejected' || b.status === 'expired').length

  const figures = [
    ...(can('marketplace') ? [{ label: 'Open requests', value: badges?.open_requests ?? open.length, href: '/marketplace' }] : []),
    ...(can('bids') ? [
      { label: 'Live offers', value: badges?.live_bids ?? 0, href: '/bids?stage=live' },
      { label: 'Win rate', value: decided ? `${Math.round((won / decided) * 100)}%` : '—', sub: decided ? `${won} of ${decided} decided` : 'No decisions yet', href: '/bids?stage=won' },
    ] : []),
    ...(can('pipeline') ? [{ label: 'Deals in progress', value: badges?.active_deals ?? 0, href: '/deals' }] : []),
    ...(can('team') && !can('marketplace') ? [{ label: 'People', value: people.length, href: '/setup?section=team' }] : []),
  ]

  const steps = [
    { show: true, to: '/onboarding', main: 'Upload compliance documents', sub: 'Ficium must approve them before you can bid.' },
    { show: can('team'), to: '/setup?section=team', main: 'Add your departments and people', sub: 'A department decides what its people open and sign off.' },
    { show: can('products'), to: '/setup?section=products', main: 'Set your product limits', sub: 'Rates, amounts and terms every offer must respect.' },
    { show: can('settings'), to: '/setup?section=controls', main: 'Choose your controls', sub: 'Which actions need a second person.' },
  ].filter((s) => s.show)

  if (checking) return <PageFrame><SkeletonCard /></PageFrame>
  return (
    <PageFrame>
      <SectionHeader title={first ? `${hello}, ${first}` : hello} subtitle={today}
        badge={live === undefined ? undefined : <StatusBadge status={live ? 'active' : 'pending'} label={live ? 'Marketplace open' : 'Setting up'} />} />

      {live === false && (
        <div className="mb-10">
          <Rows title="Get ready to go live" to="/setup" more="Open Setup" empty={null}>
            {steps.map((s) => <Line key={s.to} to={s.to} main={s.main} sub={s.sub} end={<ChevronRight className="w-4 h-4 text-muted" aria-hidden />} />)}
          </Rows>
        </div>
      )}

      <section aria-label="Needs you" className="mb-10">
        <h2 className="text-[16px] font-semibold text-ink pb-2.5 border-b border-line">Needs you</h2>
        {todo.length === 0 ? (
          <p className="flex items-center gap-2.5 py-4 text-[14px] text-muted border-b border-line"><CircleCheck className="w-[18px] h-[18px] text-emerald-700" aria-hidden />Nothing is waiting for you.</p>
        ) : (
          <ul>
            {todo.map((t) => (
              <li key={t.to + t.text} className="border-b border-line">
                <Link to={t.to} className="flex items-center gap-3 py-3 -mx-2 px-2 rounded-lg text-[14.5px] text-ink hover:bg-rail focus-visible:outline-2 focus-visible:outline-ficium">
                  <span className="w-2 h-2 rounded-full bg-ficium shrink-0" aria-hidden /><span className="flex-1">{t.text}</span><ChevronRight className="w-4 h-4 text-muted" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {live !== false && figures.length > 0 && <div className="mb-10"><Figures items={figures} loading={!badges} /></div>}

      <div className="grid gap-10 lg:grid-cols-2">
        {can('marketplace') && live === true && (
          <Rows title="Newest requests" to="/marketplace" more="All requests" empty={!loadingRequests && newest.length === 0 ? 'No open requests right now.' : null}>
            {newest.map((r) => (
              <Line key={r.id} to={can('bids') ? `/bids/new/${r.id}` : '/marketplace'} main={r.product_label ?? r.product_type.replace(/_/g, ' ')} sub={`Posted ${formatDistanceToNow(r.created_at)}${r.ficium_risk_tier ? `, tier ${r.ficium_risk_tier}` : ''}`}
                end={<><span className="block font-semibold text-ink tabular-nums">{formatAmount(Number(r.amount), r.currency)}</span>{r.term_months && <span className="block text-[13px] text-muted">{r.term_months} months</span>}</>} />
            ))}
          </Rows>
        )}
        {can('bids') && live !== false && (
          <Rows title="Your latest offers" to="/bids" more="All bids" empty={!loadingBids && bids.length === 0 ? 'You have not sent an offer yet.' : null}>
            {bids.slice(0, 5).map((b) => (
              <Line key={b.id} to={`/bids/${b.id}`} main={b.product_label ?? (b.product_type ?? 'Offer').replace(/_/g, ' ')} sub={`Sent ${formatDistanceToNow(b.submitted_at)}, ${formatRate(b.rate)}`}
                end={<><span className="block font-semibold text-ink tabular-nums">{formatAmount(Number(b.amount_offered))}</span><StatusBadge status={b.status} /></>} />
            ))}
          </Rows>
        )}
        {can('audit') && !can('marketplace') && (
          <Rows title="Latest activity" to="/setup?section=audit" more="Audit log" empty={!loadingEvents && events.length === 0 ? 'Nothing recorded yet.' : null}>
            {events.map((e) => (
              <Line key={e.id} to="/setup?section=audit" main={<span className="inline-block first-letter:uppercase">{e.event_label.replace(/[._]/g, ' ')}</span>} sub={`${e.resource_label ?? e.resource_type ?? 'Portal'}, ${formatDistanceToNow(e.created_at)}`} end={<StatusBadge status={e.outcome} />} />
            ))}
          </Rows>
        )}
      </div>
      {!can('marketplace') && !can('bids') && !can('audit') && todo.length === 0 && figures.length === 0 && (
        <EmptyState title="You can't open much yet" description="Ask your bank's administrator which pages you should have." />
      )}
    </PageFrame>
  )
}
