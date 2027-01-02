/**
 * Where this bank's net worth ranges start. A bank sees which of its own ranges a client is in, never the figure, and its
 * tiers, rules for new requests and automatic offers use these limits. No "try it" here on purpose: trying limits would give the figure away.
 */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { Btn, FormField, InlineAlert, inputCls } from '@/institution/components/primitives'
import { currency, locale } from '@/shared/lib/market'
import { portalApi } from '@/shared/lib/portalApi'
import { TIERS_KEY } from '../hooks'
import { small, swap } from './Conditions'

interface Version { version_no: number; limits: number[] | null; is_live: boolean; live_from: string; asked_by: string | null; approved_by: string | null }
interface State {
  limits: number[]; own: boolean; starting: number[]; used_by: { name: string; amount: number }[]; can_change: boolean; history: Version[]
  pending: { limits: number[] | null; reason: string | null; maker_name: string | null; created_at: string } | null
}
const URL = '/institution/net-worth-ranges'
const money = (n: number) => n.toLocaleString(locale())
const day = (s: string) => new Date(s).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })
const ranges = (l: number[]) => ['Below 0', ...l.map((x, i) => (i ? `${money(l[i - 1]!)} to ${money(x)}` : `0 to ${money(x)}`)), `${money(l[l.length - 1]!)} or more`]

function Edit({ s, onClose, onSent }: { s: State; onClose: () => void; onSent: (pending: boolean) => void }) {
  const qc = useQueryClient()
  const [rows, setRows] = useState(() => s.limits.map(money))
  const [reason, setReason] = useState('')
  const [wrong, setWrong] = useState<string | null>(null)
  const send = useMutation({
    mutationFn: (limits: number[] | null) => portalApi.put<{ pending: boolean }>(URL, { limits, reason: reason.trim() || null }),
    onSuccess: async (r) => { await qc.invalidateQueries(); onSent(r.pending) },
  })
  const go = () => {
    const limits = rows.map((r) => Number(r.replace(/[,\s]/g, '')))
    if (!limits.length || limits.some((x) => !Number.isInteger(x) || x <= 0)) return setWrong('Write every limit as a whole amount.')
    setWrong(null); send.mutate(limits.sort((a, b) => a - b))
  }
  return (
    <div className="mt-3 space-y-4">
      <div role="group" aria-label="A new range starts at" className="space-y-2">
        <p className="text-[13px] font-semibold text-ink">A new range starts at ({currency()})</p>
        {rows.map((r, i) => (
          <div key={i} className="flex items-center gap-2">
            <input className={`${small} w-44 tabular-nums`} inputMode="numeric" aria-label={`Limit ${i + 1}`} value={r} onChange={(e) => setRows(swap(rows, i, e.target.value))} />
            <button type="button" aria-label={`Remove limit ${i + 1}`} className="p-1.5 text-muted hover:text-red-600" onClick={() => setRows(rows.filter((_, j) => j !== i))}><Trash2 className="w-4 h-4" /></button>
          </div>
        ))}
        {rows.length < 10 && <Btn size="sm" variant="ghost" icon={Plus} onClick={() => setRows([...rows, ''])}>Add a limit</Btn>}
      </div>
      <div className="max-w-xl"><FormField label="Reason" hint="The person who approves reads it."><input className={inputCls} aria-label="Reason for the ranges" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} /></FormField></div>
      {(wrong || send.isError) && <InlineAlert variant="error">{wrong ?? send.error?.message}</InlineAlert>}
      <div className="flex flex-wrap gap-2">
        <Btn size="sm" loading={send.isPending} onClick={go}>Send for approval</Btn>
        {s.own && <Btn size="sm" variant="secondary" disabled={send.isPending} onClick={() => send.mutate(null)}>Back to Ficium’s</Btn>}
        <Btn size="sm" variant="ghost" onClick={onClose}>Cancel</Btn>
      </div>
    </div>
  )
}

export function NetWorthRanges() {
  const { data: s } = useQuery({ queryKey: [...TIERS_KEY, 'net-worth'], queryFn: () => portalApi.get<State>(URL), retry: false })
  const [editing, setEditing] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  if (!s?.limits?.length) return null            // an older API
  const usedBy = (x: number) => s.used_by.filter((u) => u.amount === x).map((u) => u.name)
  return (
    <section aria-label="Net worth ranges" className="rounded-xl border border-line bg-white p-4 text-[14px]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-bold text-ink">Net worth ranges</h3>
          <p className="text-muted mt-1 max-w-[68ch]">You see which range a client is in, never the figure. {s.own ? 'These are your own.' : 'These are Ficium’s, to start with. Set your own.'} Tiers, rules for new requests and automatic offers use these limits.</p>
        </div>
        {s.can_change && !s.pending && !editing && <Btn size="sm" variant="secondary" onClick={() => { setDone(null); setEditing(true) }}>Change ranges</Btn>}
      </div>
      {done && !s.pending && <div className="mt-3"><InlineAlert variant="success" onDismiss={() => setDone(null)}>{done}</InlineAlert></div>}
      {s.pending && (
        <div className="mt-3"><InlineAlert variant="warning">
          {s.pending.maker_name ?? 'A colleague'} asked for {s.pending.limits ? `new ranges, starting at ${s.pending.limits.map(money).join(', ')}` : 'Ficium’s ranges'}{s.pending.reason && `: ${s.pending.reason}`}. A second person must approve.{' '}
          <Link to="/inbox?section=internal" className="font-semibold underline">Open approvals</Link>
        </InlineAlert></div>
      )}
      {editing ? <Edit s={s} onClose={() => setEditing(false)} onSent={(p) => { setEditing(false); setDone(p ? 'Sent. It takes effect when a second person approves it.' : 'Done. They are in use now.') }} /> : (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {ranges(s.limits).map((r) => <li key={r} className="rounded-full bg-ink/6 px-2.5 py-1 text-[13px] tabular-nums">{r}</li>)}
        </ul>
      )}
      {s.used_by.length > 0 && (
        <p className="mt-3 text-[13.5px] text-muted">In use, so they can’t be removed: {s.limits.filter((x) => usedBy(x).length).map((x) => `${money(x)} (${usedBy(x).join('; ')})`).join(', ')}.</p>
      )}
      {s.history.length > 0 && (
        <details className="mt-3 text-[13.5px]">
          <summary className="cursor-pointer text-muted">History</summary>
          <ul className="mt-1.5 space-y-1">
            {s.history.map((v) => <li key={v.version_no}>{day(v.live_from)}: {v.limits ? v.limits.map(money).join(', ') : 'Ficium’s ranges'}{v.asked_by && <span className="text-muted">. Asked by {v.asked_by}{v.approved_by && `, approved by ${v.approved_by}`}</span>}</li>)}
          </ul>
        </details>
      )}
    </section>
  )
}
