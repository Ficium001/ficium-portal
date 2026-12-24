/** Fees as rows: name, amount or percent, paid once or monthly. They feed the APR. */
import { Plus, Trash2 } from 'lucide-react'
import { inputCls } from '@/institution/components/primitives'
import type { FeeRow } from '@/institution/lib/fees'

const COMMON: Omit<FeeRow, 'id' | 'value'>[] = [
  { label: 'Processing fee', type: 'percent', when: 'upfront' },
  { label: 'Valuation fee', type: 'fixed', when: 'upfront' },
  { label: 'Account fee', type: 'fixed', when: 'monthly' },
]
const cell = `${inputCls} px-3 py-2`

export function FeeEditor({ fees, onChange, currency }: { fees: FeeRow[]; onChange: (f: FeeRow[]) => void; currency: string }) {
  const add = (f: Omit<FeeRow, 'id' | 'value'>) => onChange([...fees, { ...f, value: '', id: Math.max(-1, ...fees.map((x) => x.id)) + 1 }])
  const set = (id: number, patch: Partial<FeeRow>) => onChange(fees.map((f) => (f.id === id ? { ...f, ...patch } : f)))
  const kind = (f: FeeRow) => (f.type === 'percent' ? 'percent' : f.when)
  return (
    <div className="space-y-2">
      {fees.map((f) => (
        <div key={f.id} className="grid grid-cols-[1fr_1.3fr_auto] sm:grid-cols-[1.4fr_0.8fr_1.2fr_auto] gap-2 items-center">
          <input className={`${cell} col-span-2 sm:col-span-1`} aria-label="Fee name" placeholder="Fee name" maxLength={60} value={f.label} onChange={(e) => set(f.id, { label: e.target.value })} />
          <button type="button" aria-label={`Remove ${f.label || 'fee'}`} onClick={() => onChange(fees.filter((x) => x.id !== f.id))}
                  className="sm:order-last p-2 rounded-lg text-muted hover:text-bad hover:bg-red-50"><Trash2 className="w-4 h-4" /></button>
          <input className={cell} aria-label={`${f.label || 'Fee'} value`} inputMode="decimal" placeholder={f.type === 'percent' ? '1' : '5000'} value={f.value} onChange={(e) => set(f.id, { value: e.target.value })} />
          <select className={cell} aria-label={`${f.label || 'Fee'} type`} value={kind(f)}
                  onChange={(e) => set(f.id, e.target.value === 'percent' ? { type: 'percent', when: 'upfront' } : { type: 'fixed', when: e.target.value as FeeRow['when'] })}>
            <option value="percent">% of amount</option>
            <option value="upfront">{currency}, once</option>
            <option value="monthly">{currency}, monthly</option>
          </select>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        {[...COMMON.filter((c) => !fees.some((f) => f.label === c.label)), { label: '', type: 'fixed', when: 'upfront' } as const].map((c) => (
          <button key={c.label || 'other'} type="button" onClick={() => add(c)}
                  className="inline-flex items-center gap-1 text-[13px] font-semibold text-ficium border border-ficium/25 rounded-full px-3 py-1.5 hover:bg-ficium/5">
            <Plus className="w-3 h-3" aria-hidden /> {c.label || 'Other fee'}
          </button>
        ))}
      </div>
    </div>
  )
}
