/**
 * TiersEditor — name the tiers, say who belongs in each, try them on recent requests, send for approval.
 * A client gets the best tier whose conditions are all true. Nothing changes until a second person approves.
 */
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Copy, FlaskConical, Plus, Trash2 } from 'lucide-react'
import { Btn, FormField, InlineAlert, inputCls } from '@/institution/components/primitives'
import { currency } from '@/shared/lib/market'
import { formatAmount } from '@/shared/lib/format'
import { portalApi, PortalApiError } from '@/shared/lib/portalApi'
import {
  MAX_TIERS, addTier, letter, newCond, optionName, productName, removeTier, tierName, tierReasons, toDraft, toPolicy,
  type Draft, type DraftCond, type DraftGroup, type Field, type Policy, type TiersPreview, type TiersState,
} from '../lib/tiers'

const message = (e: unknown) => (e instanceof PortalApiError ? e.message : 'That did not work. Please retry.')
/** The shared input without its full width, so a condition fits on one line. */
const small = inputCls.replace('w-full ', '')
const swap = <T,>(xs: T[], i: number, x: T) => xs.map((y, j) => (j === i ? x : y))

function Chips({ all, on, label, name, onChange, off = [] }: {
  all: string[]; on: string[]; off?: string[]; label: string; name: (x: string) => string; onChange: (next: string[]) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {all.map((x) => {
        const picked = on.includes(x)
        return (
          <button key={x} type="button" aria-pressed={picked} disabled={off.includes(x)}
                  onClick={() => onChange(picked ? on.filter((y) => y !== x) : all.filter((y) => y === x || on.includes(y)))}
                  className={`px-2.5 py-1 rounded-full text-[13px] border disabled:opacity-40 ${picked
                    ? 'bg-ficium text-white border-ficium' : 'bg-white text-ink border-line hover:border-ficium/40'}`}>
            {name(x)}
          </button>
        )
      })}
    </div>
  )
}

function ConditionRow({ c, fields, onChange, onRemove }: { c: DraftCond; fields: Field[]; onChange: (c: DraftCond) => void; onRemove: () => void }) {
  const f = fields.find((x) => x.field === c.field) ?? fields[0]!
  const unit = f.unit === 'pct' ? '%' : f.unit === 'years' ? 'years' : f.unit === 'money' ? currency() : ''
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select className={`${small} max-w-full`} aria-label="Condition" value={c.field}
              onChange={(e) => onChange(newCond(fields.find((x) => x.field === e.target.value)!))}>
        {fields.map((x) => <option key={x.field} value={x.field}>{x.label}</option>)}
      </select>
      {f.kind === 'num' && (
        <>
          <select className={small} aria-label="Comparison" value={c.op} onChange={(e) => onChange({ ...c, op: e.target.value as DraftCond['op'] })}>
            <option value="gte">at least</option><option value="lte">at most</option><option value="between">between</option>
          </select>
          <input className={`${small} w-28 tabular-nums`} inputMode="decimal" aria-label={c.op === 'between' ? 'From' : 'Value'} value={c.a}
                 onChange={(e) => onChange({ ...c, a: e.target.value })} />
          {c.op === 'between' && <><span className="text-[13px] text-muted">and</span>
            <input className={`${small} w-28 tabular-nums`} inputMode="decimal" aria-label="To" value={c.b} onChange={(e) => onChange({ ...c, b: e.target.value })} /></>}
          <span className="text-[13px] text-muted">{unit}</span>
        </>
      )}
      {f.kind === 'bool' && (
        <select className={small} aria-label="Value" value={c.a} onChange={(e) => onChange({ ...c, a: e.target.value })}>
          <option value="true">Yes</option><option value="false">No</option>
        </select>
      )}
      {f.kind === 'str' && <Chips all={f.options ?? []} on={c.many} label={f.label} name={optionName} onChange={(many) => onChange({ ...c, many })} />}
      <button type="button" aria-label={`Remove ${f.label.toLowerCase()}`} className="ml-auto p-1.5 text-muted hover:text-red-600" onClick={onRemove}>
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
  )
}

function Group({ g, names, fields, sold, taken, onChange, onRemove }: {
  g: DraftGroup; names: string[]; fields: Field[]; sold: string[]; taken: string[]; onChange: (g: DraftGroup) => void; onRemove?: () => void
}) {
  const set = (i: number, conds: DraftCond[] | null) => onChange({ ...g, rules: swap(g.rules, i, conds) })
  const last = g.rules.reduce((at, r, i) => (r ? i : at), -1)
  return (
    <section aria-label={`Rules for ${g.products.map(productName).join(', ') || 'products'}`} className="rounded-xl border border-line bg-white p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <FormField label="These rules are for">
          <Chips all={sold} on={g.products} off={taken} label="Products" name={productName} onChange={(products) => onChange({ ...g, products })} />
        </FormField>
        {onRemove && <Btn size="sm" variant="ghost" icon={Trash2} onClick={onRemove}>Remove this set</Btn>}
      </div>
      {names.map((n, i) => {
        const conds = g.rules[i] ?? null
        const above = g.rules.slice(0, i).reverse().find((r) => r?.length)
        return (
          <div key={i} className="border-t border-line pt-3">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <h4 className="text-[14px] font-bold text-ink">{letter(i)}{n.trim() && `, ${n.trim()}`}</h4>
              <span className="text-[13px] text-muted">
                {!conds ? 'Not used for these products' : conds.length ? 'All of these must be true'
                  : i === last ? 'Everyone else' : 'Add a condition: only the last tier can take everyone else'}
              </span>
              {conds && <button type="button" className="ml-auto text-[13px] text-muted underline" onClick={() => set(i, null)}>Don’t use</button>}
            </div>
            <div className="space-y-2">
              {conds?.map((c, j) => (
                <ConditionRow key={j} c={c} fields={fields} onChange={(x) => set(i, swap(conds, j, x))} onRemove={() => set(i, conds.filter((_, k) => k !== j))} />
              ))}
            </div>
            <div className="flex flex-wrap gap-1 mt-1">
              <Btn size="sm" variant="ghost" icon={Plus} onClick={() => set(i, [...(conds ?? []), newCond(fields[0]!)])}>Add condition</Btn>
              {!conds?.length && above && <Btn size="sm" variant="ghost" icon={Copy} onClick={() => set(i, above.map((c) => ({ ...c, many: [...c.many] })))}>Copy from the tier above</Btn>}
              {!conds && i === names.length - 1 && i > last && last >= 0 && <Btn size="sm" variant="ghost" onClick={() => set(i, [])}>Take everyone else</Btn>}
            </div>
          </div>
        )
      })}
    </section>
  )
}

function PreviewPanel({ p }: { p: TiersPreview }) {
  if (!p.requests_checked) return <InlineAlert variant="info">No request for these products in the last {p.days} days, so there is nothing to try them on yet.</InlineAlert>
  const bars = [...p.tiers.map((t) => ({ key: t.code, label: `${t.code}, ${t.name}`, count: t.count })), { key: '-', label: 'In no tier', count: p.unclassified }]
  return (
    <div className="rounded-xl border border-line bg-white p-4 space-y-4" aria-live="polite">
      <p className="text-[14px] font-semibold text-ink">Where the last {p.requests_checked} {p.requests_checked === 1 ? 'request' : 'requests'} would land ({p.days} days)</p>
      <ul className="space-y-2">
        {bars.map((b) => (
          <li key={b.key} className="grid grid-cols-[9rem_1fr_2.5rem] items-center gap-3 text-[13.5px]">
            <span className="truncate text-ink">{b.label}</span>
            <span className="h-2.5 rounded-full bg-ink/6"><span className={`block h-full rounded-full ${b.key === '-' ? 'bg-ink/30' : 'bg-ficium'}`} style={{ width: `${(100 * b.count) / p.requests_checked}%` }} /></span>
            <span className="text-right tabular-nums font-semibold">{b.count}</span>
          </li>
        ))}
      </ul>
      {p.unclassified > 0 && <p className="text-[13.5px] text-muted">Clients in no tier get no automatic offer. They still show in the Marketplace, and a person decides.</p>}
      <div className="space-y-2">
        {p.sample.map((s) => (
          <details key={s.request_id} className="rounded-lg bg-cream px-3 py-2 text-[13.5px]">
            <summary className="cursor-pointer">
              {s.product_label}, {formatAmount(Number(s.amount), s.currency)}: <span className="text-muted">{tierName(s.was) ?? 'no tier'} now,</span>{' '}
              <span className="font-semibold">{tierName(s.now) ?? 'no tier'}</span> with these rules
            </summary>
            <ul className="mt-2 space-y-1 text-ink/80">{tierReasons({ ...s.now, source: 'bank', covered: true }).map((w) => <li key={w}>{w}</li>)}</ul>
          </details>
        ))}
      </div>
    </div>
  )
}

export function TiersEditor({ state, start, onClose, onSent }: { state: TiersState; start: Policy; onClose: () => void; onSent: (pending: boolean) => void }) {
  const qc = useQueryClient()
  const [d, setD] = useState<Draft>(() => toDraft(start))
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const change = (next: Draft) => { setD(next); preview.reset() }

  const preview = useMutation({ mutationFn: (policy: Policy) => portalApi.post<TiersPreview>('/institution/client-tiers/preview', { policy }), onError: (e) => setError(message(e)) })
  const send = useMutation({
    mutationFn: (policy: Policy) => portalApi.put<{ pending: boolean }>('/institution/client-tiers', { policy, reason: reason.trim() || null }),
    onError: (e) => setError(message(e)),
    onSuccess: async (r) => { await qc.invalidateQueries(); onSent(r.pending) },
  })
  const go = (how: (p: Policy) => void) => {
    setError(null)
    const p = toPolicy(d, state.fields)
    if (typeof p === 'string') setError(p)
    else how(p)
  }

  // A product the bank no longer sells stays visible while a set of rules still names it.
  const sold = [...new Set([...state.products, ...d.groups.flatMap((g) => g.products)])]
  const used = d.groups.flatMap((g) => g.products)
  const without = sold.filter((p) => !used.includes(p))

  return (
    <div className="space-y-6">
      <section aria-label="Your tiers">
        <h3 className="text-[15px] font-bold text-ink">1. Name your tiers, best first</h3>
        <div className="mt-3 space-y-2 max-w-md">
          {d.names.map((n, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="w-7 h-7 shrink-0 grid place-items-center rounded-full bg-ficium/10 text-ficium text-[13px] font-bold">{letter(i)}</span>
              <input className={inputCls} aria-label={`Name of tier ${letter(i)}`} maxLength={40} value={n} onChange={(e) => change({ ...d, names: swap(d.names, i, e.target.value) })} />
              <button type="button" aria-label={`Remove tier ${letter(i)}`} disabled={d.names.length === 1} className="p-1.5 text-muted hover:text-red-600 disabled:opacity-30" onClick={() => change(removeTier(d, i))}>
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
          {d.names.length < MAX_TIERS && <Btn size="sm" variant="ghost" icon={Plus} onClick={() => change(addTier(d))}>Add tier</Btn>}
        </div>
      </section>

      <section aria-label="Who belongs in each tier" className="space-y-3">
        <div>
          <h3 className="text-[15px] font-bold text-ink">2. Say who belongs in each</h3>
          <p className="text-[14px] text-muted mt-1 max-w-[68ch]">A client gets the best tier where every condition is true. If something isn’t known, the condition isn’t met.</p>
        </div>
        {d.groups.map((g, i) => (
          <Group key={i} g={g} names={d.names} fields={state.fields} sold={sold} taken={d.groups.flatMap((o, j) => (j === i ? [] : o.products))}
                 onChange={(next) => change({ ...d, groups: swap(d.groups, i, next) })}
                 onRemove={d.groups.length > 1 ? () => change({ ...d, groups: d.groups.filter((_, j) => j !== i) }) : undefined} />
        ))}
        {without.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-[13.5px] text-muted">
            <span>No tier for: {without.map(productName).join(', ')}.</span>
            <Btn size="sm" variant="secondary" icon={Plus} onClick={() => change({ ...d, groups: [...d.groups, { products: without, rules: d.names.map(() => null) }] })}>Add rules for them</Btn>
          </div>
        )}
      </section>

      <section aria-label="Try and send" className="space-y-3">
        <h3 className="text-[15px] font-bold text-ink">3. Try them, then send for approval</h3>
        <Btn variant="secondary" icon={FlaskConical} loading={preview.isPending} onClick={() => go((p) => preview.mutate(p))}>Try on recent requests</Btn>
        {preview.data && <PreviewPanel p={preview.data} />}
        <div className="max-w-xl">
          <FormField label="Reason" hint="The person who approves reads it.">
            <input className={inputCls} aria-label="Reason" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          </FormField>
        </div>
        {error && <InlineAlert variant="error">{error}</InlineAlert>}
        <div className="flex gap-2">
          <Btn loading={send.isPending} onClick={() => go((p) => send.mutate(p))}>Send for approval</Btn>
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
        </div>
      </section>
    </div>
  )
}
