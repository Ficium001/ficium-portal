/**
 * API calls (Setup › Developers): every call the bank's systems made, newest first, kept 90 days.
 * A row opens beside the list: why it failed, what to do, and the call to make again. No bodies and
 * no query values are kept, so none are shown.
 */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink, ListTree } from 'lucide-react'
import { useApiKeys } from '@/institution/hooks/useInstitution'
import { Btn, EmptyState, InlineAlert, StatusBadge } from '@/institution/components/primitives'
import { API_URL } from '@/shared/lib/portalApi'
import { Choice, DataList, Sub, type Column } from '@/shared/ui/list/DataList'
import { useApiCalls, useUsage, type ApiCall } from './api'
import { Code, Copy, Details, Explained, LogBar, SidePanel, Words, page, useFilters, when } from './parts'

const State = ({ call }: { call: ApiCall }) =>
  <StatusBadge status={call.error ? 'failed' : 'success'} label={call.error ? `${call.status} ${call.error}` : String(call.status)} />

/** Safe to paste in a shell whatever the address holds: it was written by whoever made the call. */
export const again = (c: Pick<ApiCall, 'method' | 'path'>) => [
  `curl ${c.method === 'GET' ? '' : `-X ${c.method} `}'${API_URL}${encodeURI(c.path).replaceAll("'", '%27')}'`,
  '-H "Authorization: Bearer $FICIUM_KEY"',
  ...(c.method === 'GET' ? [] : ['-H "Content-Type: application/json"', '-d @body.json']),
].join(' \\\n  ')

/** The deal or bid a call was about, if its address names one. */
const about = (path: string) => /^\/v1\/(pipeline|bids)\/([0-9a-f-]{36})/i.exec(path)

function CallPanel({ call, onClose }: { call: ApiCall; onClose: () => void }) {
  const [, kind, id] = about(call.path) ?? []
  const thing = kind === 'bids' ? 'bid' : 'deal'
  return (
    <SidePanel title={call.title} state={<State call={call} />} onClose={onClose}>
      {call.error && <Explained why={<>{call.means && <p><Words>{call.means}</Words></p>}{call.message && <p>{call.message}</p>}</>}
                                fix={call.fix && <p><Words>{call.fix}</Words></p>} />}
      <Details rows={[
        ['When', `${when(call.at)}, answered in ${call.duration_ms} ms`],
        ['Address', <code className="font-mono text-[13px] break-all">{call.method} {call.path}</code>],
        ['Key', <Link to={page('api-keys')} className="text-ficium font-semibold hover:underline">{call.key_label} ({call.key_prefix}…)</Link>],
        ['From', call.client_ip],
        ['Request ID', <span className="flex flex-wrap items-center gap-x-1"><code className="font-mono text-[13px] break-all select-all">{call.request_id}</code><Copy text={call.request_id} /></span>],
      ]} />
      {call.operation && <Code title="Make it again">{again(call)}</Code>}
      <ul className="space-y-2 text-[14px] font-semibold text-ficium [&_a]:hover:underline">
        <li><a href={`${API_URL}${call.docs}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5">
          {call.operation ? `“${call.title}” in the reference` : 'The reference'} <ExternalLink className="w-3.5 h-3.5" aria-hidden /></a></li>
        {id && <li><Link to={page('api-calls', { q: id })} onClick={onClose}>All calls about this {thing}</Link></li>}
        {id && <li><Link to={page('events', { q: id })}>What we sent you about this {thing}</Link></li>}
      </ul>
      <Copy label="Copy a link to this call" text={`${window.location.origin}${page('api-calls', { q: call.request_id })}`} />
    </SidePanel>
  )
}

const COLUMNS: Column<ApiCall>[] = [
  { key: 'call', label: 'Call', cell: (c) => <>{c.title}<Sub><code className="font-mono break-all">{c.method} {c.path}</code></Sub></> },
  { key: 'answer', label: 'Answer', cell: (c) => <State call={c} /> },
  { key: 'key', label: 'Key', cell: (c) => c.key_label },
  { key: 'took', label: 'Took', num: true, cell: (c) => <span className="whitespace-nowrap">{c.duration_ms} ms</span> },
  { key: 'when', label: 'When', cell: (c) => <time dateTime={c.at} className="whitespace-nowrap">{when(c.at)}</time> },
]

export function ApiCalls() {
  const f = useFilters(['q', 'operation', 'result', 'error', 'key', 'since', 'until'])
  const { q, operation, result, error, key, since, until } = f.values
  const calls = useApiCalls({ q, operation, result, error, key_id: key, since, until })
  const { data: keys = [] } = useApiKeys()
  const { data: usage } = useUsage('month')              // what to offer: only what happened
  const [open, setOpen] = useState<ApiCall | null>(null)
  const rows = calls.data?.pages.flatMap((p) => p.rows) ?? []

  // A request id finds one call: show it, not a list of one.
  const only = rows.length === 1 && rows[0]!.request_id === q ? rows[0]! : null
  const [found, setFound] = useState<number | null>(null)
  if ((only?.id ?? null) !== found) { setFound(only?.id ?? null); if (only) setOpen(only) }

  return (
    <div>
      <LogBar label="Search API calls" hint="Request ID, deal ID or /v1/bids" q={q} until={until} on={f.on} onClear={f.clear}
              onSearch={(text) => f.set({ q: text })} onUntil={(iso) => f.set({ until: iso, since: '' })}>
        <Choice label="Call" value={operation} onChange={(v) => f.set({ operation: v })}
              options={(usage?.operations ?? []).map((o) => ({ value: o.operation || 'unknown', label: o.title }))} />
        <Choice label="Answer" value={error || result} onChange={(v) => f.set(v === 'failed' ? { result: v, error: '' } : { result: '', error: v })}
              options={[{ value: 'failed', label: 'Failed' }, ...(usage?.errors ?? []).map((e) => ({ value: e.error, label: e.error }))]} />
        <Choice label="Key" value={key} onChange={(v) => f.set({ key: v })} options={keys.map((k) => ({ value: k.id, label: `${k.label} (${k.key_prefix}…)` }))} />
      </LogBar>
      {since && <p className="pb-3 text-[13px] text-muted">From {when(since)}{until && ` to ${when(until)}`}</p>}
      {calls.error && <div className="pb-3"><InlineAlert variant="error">{calls.error.message}</InlineAlert></div>}
      {!calls.error && (
        <DataList id="api-calls" label="API calls" items={rows} rowKey={(c) => String(c.id)} columns={COLUMNS} loading={calls.isLoading} serverPaged onOpen={setOpen}
          empty={f.on
            ? <EmptyState icon={ListTree} title="No call matches" description="Calls appear here a few seconds after they are made."
                          action={<Btn size="sm" variant="secondary" onClick={f.clear}>Clear the filters</Btn>} />
            : <EmptyState icon={ListTree} title="No calls yet" description="Every call your systems make with an API key appears here for 90 days." />}
          footer={calls.hasNextPage && <div className="pt-4"><Btn size="sm" variant="secondary" loading={calls.isFetchingNextPage} onClick={() => void calls.fetchNextPage()}>Show older calls</Btn></div>} />
      )}
      {open && <CallPanel call={open} onClose={() => setOpen(null)} />}
    </div>
  )
}
