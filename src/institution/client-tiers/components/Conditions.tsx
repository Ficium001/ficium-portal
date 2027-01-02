/** One condition on a client or a request: what, how it compares, and the value. Client tiers, new requests and deal steps write their rules with it. */
 
import { Trash2 } from 'lucide-react'
import { inputCls } from '@/institution/components/primitives'
import { currency, locale } from '@/shared/lib/market'
import { newCond, optionName, type DraftCond, type Field } from '../lib/tiers'

/** The shared input without its full width, so a condition fits on one line. */
export const small = inputCls.replace('w-full ', '')
export const swap = <T,>(xs: T[], i: number, x: T) => xs.map((y, j) => (j === i ? x : y))

export function Chips({ all, on, label, name, onChange, off = [] }: {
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

/** An amount to type, or one of a few to choose from. */
export function Amount({ label, value, choices, onChange }: { label: string; value: string; choices?: number[]; onChange: (v: string) => void }) {
  if (!choices) return <input className={`${small} w-26 tabular-nums`} inputMode="decimal" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
  return (
    <select className={small} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="" disabled>Choose</option>
      {[0, ...choices].map((x) => <option key={x} value={x}>{x.toLocaleString(locale())}</option>)}
    </select>
  )
}

export function ConditionRow({ c, fields, onChange, onRemove }: { c: DraftCond; fields: Field[]; onChange: (c: DraftCond) => void; onRemove: () => void }) {
  const f = fields.find((x) => x.field === c.field) ?? fields[0]!
  const unit = f.unit === 'pct' ? '%' : f.unit === 'years' || f.unit === 'months' ? f.unit : f.unit === 'money' ? currency() : ''
  return (
    <div className="flex items-start gap-2">
      <div className="flex-1 min-w-0 flex flex-wrap items-center gap-2">
        <select className={`${small} w-full sm:w-[20.5rem]`} title={f.label} aria-label="Condition" value={c.field}
                onChange={(e) => onChange(newCond(fields.find((x) => x.field === e.target.value)!))}>
          {fields.map((x) => <option key={x.field} value={x.field}>{x.label}</option>)}
        </select>
        {f.kind === 'num' && (
          <>
            <select className={small} aria-label="Comparison" value={c.op} onChange={(e) => onChange({ ...c, op: e.target.value as DraftCond['op'] })}>
              <option value="gte">at least</option><option value="lte">at most</option><option value="between">between</option>
            </select>
            <Amount label={c.op === 'between' ? 'From' : 'Value'} value={c.a} choices={f.choices} onChange={(a) => onChange({ ...c, a })} />
            {c.op === 'between' && <><span className="text-[13px] text-muted">and</span>
              <Amount label="To" value={c.b} choices={f.choices} onChange={(b) => onChange({ ...c, b })} /></>}
            <span className="text-[13px] text-muted">{unit}</span>
          </>
        )}
        {f.kind === 'bool' && (
          <select className={small} aria-label="Value" value={c.a} onChange={(e) => onChange({ ...c, a: e.target.value })}>
            <option value="true">Yes</option><option value="false">No</option>
          </select>
        )}
        {f.kind === 'str' && <div className="flex-1 min-w-[12rem]"><Chips all={f.options ?? []} on={c.many} label={f.label} name={(x) => f.names?.[x] ?? optionName(x)} onChange={(many) => onChange({ ...c, many })} /></div>}
      </div>
      <button type="button" aria-label={`Remove ${f.label.toLowerCase()}`} className="shrink-0 mt-1 p-1.5 text-muted hover:text-red-600" onClick={onRemove}>
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
  )
}
