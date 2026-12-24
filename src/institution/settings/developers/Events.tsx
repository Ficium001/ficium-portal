/**
 * Events (Setup › Developers): everything Ficium told the bank's systems, to every endpoint, kept
 * 90 days. A row opens beside the list: what was sent, what the bank's server answered, what to do.
 */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink, Send, Webhook } from 'lucide-react'
import { useResendEvents, useWebhookEvents, useWebhooks } from '@/institution/hooks/useInstitution'
import { formatDistanceToNow } from '@/institution/lib/utils'
import { Btn, EmptyState, InlineAlert, StatusBadge } from '@/institution/components/primitives'
import { API_URL } from '@/shared/lib/portalApi'
import { Choice, DataList, Sub, type Column } from '@/shared/ui/list/DataList'
import { useEvents, type WebhookDelivery } from './api'
import { Code, Copy, Details, Explained, LogBar, SidePanel, count, isId, page, useFilters, when } from './parts'

export function outcome(d: WebhookDelivery): string {
  switch (d.status) {
    case 'delivered': return d.attempts > 1 ? `Delivered after ${count(d.attempts, 'attempt')}` : 'Delivered'
    case 'pending':   return d.attempts > 0 ? 'Being sent' : 'Waiting to be sent'
    case 'retrying':  return `Attempt ${d.attempts} failed${d.next_retry_at ? `, next one ${formatDistanceToNow(d.next_retry_at)}` : ''}`
    case 'abandoned': return 'Not sent'
    default:          return `Not delivered, ${count(d.attempts, 'attempt')}`
  }
}

const BADGE: Record<WebhookDelivery['status'], string> = { delivered: 'delivered', pending: 'pending', retrying: 'pending', failed: 'failed', abandoned: 'failed' }
const State = ({ event }: { event: WebhookDelivery }) => <StatusBadge status={BADGE[event.status]} label={outcome(event)} />

/** What the bank can do about an answer that was not a success. */
export function advice({ status, attempts, response_status: said }: Pick<WebhookDelivery, 'status' | 'attempts' | 'response_status'>): string | null {
  if (status === 'abandoned') return 'The endpoint was off for longer than events are kept waiting. Send it again if you still need it.'
  if (status === 'delivered' || attempts === 0) return null
  if (said === null) return 'Check that your server is running, has a valid certificate and can be reached from the internet.'
  if (said === 401 || said === 403) return 'Your server refused it. Check the signing secret it uses, and that no firewall stops Ficium.'
  if (said === 404 || said === 405) return 'Nothing accepts a POST at this address. Correct it under Webhooks.'
  if (said >= 300 && said < 400) return 'Your server sent us on to another address, and we do not follow. Enter the final address under Webhooks.'
  if (said >= 500) return 'Your server failed. Its own log has the reason, at the time of the last attempt.'
  return 'Your server did not accept it. Its answer may say why.'
}

const answer = (d: WebhookDelivery) => d.response_status !== null ? `HTTP ${d.response_status}` : d.attempts > 0 && d.status !== 'pending' ? 'No answer' : '—'

function EventPanel({ event: d, endpointOn, onClose }: { event: WebhookDelivery; endpointOn: boolean; onClose: () => void }) {
  const resend = useResendEvents()
  const test = d.event_type === 'ping'
  const final = d.status === 'delivered' || d.status === 'failed' || d.status === 'abandoned'
  const fix = advice(d)
  const deal = d.body.loan_id
  return (
    <SidePanel title={d.title} state={<State event={d} />} onClose={onClose}>
      {fix && <Explained fix={<p>{fix}</p>}
        why={d.attempts > 0 ? <p>{d.response_status === null ? d.response_body : <>Your server answered {d.response_status}{d.response_body && <>: <span className="wrap-break-word">{d.response_body}</span></>}</>}</p> : <p>It was never sent.</p>} />}
      <Details rows={[
        ['Happened', when(d.created_at)],
        ['Last attempt', d.last_attempt_at && when(d.last_attempt_at)],
        ['Attempts', String(d.attempts)],
        ['Sent again', d.resent_at && `Asked ${when(d.resent_at)}`],
        ['Endpoint', <Link to={page('webhooks')} className="text-ficium font-semibold hover:underline">{d.endpoint}</Link>],
        ['Answer', d.status === 'delivered' && `${answer(d)}${d.response_body ? `: ${d.response_body}` : ''}`],
        ['Event ID', <span className="flex flex-wrap items-center gap-x-1"><code className="font-mono text-[13px] break-all select-all">{d.event_id}</code><Copy text={d.event_id} /></span>],
      ]} />
      {resend.error && <InlineAlert variant="error">{resend.error.message}</InlineAlert>}
      {resend.isSuccess ? <InlineAlert variant="success">It is on its way again, with the same event ID.</InlineAlert>
        : final && !test && (endpointOn
          ? <Btn size="sm" variant="secondary" icon={Send} loading={resend.isPending} onClick={() => resend.mutate({ id: d.webhook_id, deliveryId: d.id })}>Send it again</Btn>
          : <p className="text-[13.5px] text-muted">The endpoint is paused. Resume it to send this again.</p>)}
      <Code title="What we send">{JSON.stringify(d.body, null, 2)}</Code>
      <ul className="space-y-2 text-[14px] font-semibold text-ficium [&_a]:hover:underline">
        {!test && <li><a href={`${API_URL}/v1/docs/events#${d.event_type}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5">
          What each field means <ExternalLink className="w-3.5 h-3.5" aria-hidden /></a></li>}
        {typeof deal === 'string' && <li><Link to={page('events', { q: deal })} onClick={onClose}>All events of this deal</Link></li>}
        {typeof deal === 'string' && <li><Link to={page('api-calls', { q: deal })}>Your calls about this deal</Link></li>}
      </ul>
    </SidePanel>
  )
}

const COLUMNS: Column<WebhookDelivery>[] = [
  { key: 'event', label: 'Event', cell: (d) => <>{d.title}<Sub><code className="font-mono break-all">{d.event_type}</code></Sub></> },
  { key: 'state', label: 'State', cell: (d) => <State event={d} /> },
  { key: 'answer', label: 'Your answer', cell: answer },
  { key: 'endpoint', label: 'Endpoint', cell: (d) => d.endpoint },
  { key: 'when', label: 'When', cell: (d) => <time dateTime={d.created_at} className="whitespace-nowrap">{when(d.created_at)}</time> },
]
const STATES = [{ value: 'delivered', label: 'Delivered' }, { value: 'waiting', label: 'On its way' }, { value: 'not_delivered', label: 'Not delivered' }]

export function Events() {
  const f = useFilters(['q', 'event', 'state', 'endpoint', 'until'])
  const { q, event, state, endpoint, until } = f.values
  const whole = q === '' || isId(q)
  const events = useEvents({ q: whole ? q : '', event_type: event, result: state, webhook_id: endpoint, until })
  const { data: hooks = [] } = useWebhooks()
  const { data: catalog = [] } = useWebhookEvents()
  const [open, setOpen] = useState<string | null>(null)
  const rows = events.data?.pages.flatMap((p) => p.rows) ?? []
  const opened = rows.find((d) => d.id === open)            // as it is now, also after it was sent again
  const on = (d: WebhookDelivery) => hooks.some((h) => h.id === d.webhook_id && (h.status === 'active' || h.status === 'failing'))

  return (
    <div>
      <LogBar label="Search events" hint="Event ID or deal ID" q={q} until={until} on={f.on} onClear={f.clear}
              onSearch={(text) => f.set({ q: text })} onUntil={(iso) => f.set({ until: iso })}>
        <Choice label="Event" value={event} onChange={(v) => f.set({ event: v })} options={catalog.map((e) => ({ value: e.key, label: e.label }))} />
        <Choice label="State" value={state} onChange={(v) => f.set({ state: v })} options={STATES} />
        <Choice label="Endpoint" value={endpoint} onChange={(v) => f.set({ endpoint: v })} options={hooks.map((h) => ({ value: h.id, label: h.label }))} />
      </LogBar>
      {!whole && <div className="pb-3"><InlineAlert variant="warning">“{q}” is not a whole ID. One looks like 3f8a1b2c-5d4e-4f60-9a71-0b2c3d4e5f60.</InlineAlert></div>}
      {events.error && <div className="pb-3"><InlineAlert variant="error">{events.error.message}</InlineAlert></div>}
      {!events.error && whole && (
        <DataList id="events" label="Events" items={rows} rowKey={(d) => d.id} columns={COLUMNS} loading={events.isLoading} serverPaged onOpen={(d) => setOpen(d.id)}
          empty={f.on
            ? <EmptyState icon={Webhook} title="No event matches" action={<Btn size="sm" variant="secondary" onClick={f.clear}>Clear the filters</Btn>} />
            : <EmptyState icon={Webhook} title="No events yet" description="What we tell your systems appears here for 90 days. It starts with an endpoint."
                          action={<Link to={page('webhooks')} className="text-[14px] font-semibold text-ficium hover:underline">Go to Webhooks</Link>} />}
          footer={events.hasNextPage && <div className="pt-4"><Btn size="sm" variant="secondary" loading={events.isFetchingNextPage} onClick={() => void events.fetchNextPage()}>Show older events</Btn></div>} />
      )}
      {opened && <EventPanel event={opened} endpointOn={on(opened)} onClose={() => setOpen(null)} />}
    </div>
  )
}
