/** "Private banking, when the net worth is at least 25 million": rules read from the top, and the first that fits wins.
    New requests and the steps of deals are sent to departments with it. */
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { Btn } from '@/institution/components/primitives'
import { ConditionRow, small, swap } from '@/institution/client-tiers/components/Conditions'
import { newCond, type Field } from '@/institution/client-tiers/lib/tiers'
import { ruleId, type DraftRule } from '../departments'

const icon = 'p-1.5 text-muted hover:text-ink disabled:opacity-30'

export function DepartmentRules({ rules, fields, departments, onChange, add, most, note }: {
  rules: DraftRule[]; fields: Field[]; departments: { key: string; name: string }[]; onChange: (next: DraftRule[]) => void
  add: string; most: number; /** What to say about one rule, e.g. how many requests it fits. */ note?: (at: number) => string | null
}) {
  const move = (i: number, by: -1 | 1) => { const next = [...rules]; next.splice(i + by, 0, ...next.splice(i, 1)); onChange(next) }
  return (
    <div className="space-y-3">
      {rules.length > 0 && (
        <ol className="space-y-3">{rules.map((r, i) => (
          <li key={r.id} aria-label={`Rule ${i + 1}`} className="rounded-xl border border-line bg-white p-3 space-y-2.5">
            <div className="flex items-center gap-2">
              <span className="text-[13px] font-bold text-muted tabular-nums">{i + 1}</span>
              <select className={`${small} flex-1 min-w-0 font-semibold`} aria-label={`Department of rule ${i + 1}`} value={r.department} onChange={(e) => onChange(swap(rules, i, { ...r, department: e.target.value }))}>
                <option value="" disabled>Choose a department</option>
                {departments.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}
                {r.department && !departments.some((d) => d.key === r.department) && <option value={r.department}>A department that no longer fits</option>}
              </select>
              <span className="flex shrink-0">
                <button type="button" className={icon} aria-label={`Move rule ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="w-4 h-4" /></button>
                <button type="button" className={icon} aria-label={`Move rule ${i + 1} down`} disabled={i === rules.length - 1} onClick={() => move(i, 1)}><ArrowDown className="w-4 h-4" /></button>
                <button type="button" className={`${icon} hover:text-red-600`} aria-label={`Remove rule ${i + 1}`} onClick={() => onChange(rules.filter((x) => x.id !== r.id))}><Trash2 className="w-4 h-4" /></button>
              </span>
            </div>
            <div className="sm:pl-5 space-y-2">
              <p className="text-[13px] text-muted">{r.when.length > 1 ? 'When all of this is true:' : 'When:'}</p>
              {r.when.map((c, j) => <ConditionRow key={j} c={c} fields={fields} onChange={(x) => onChange(swap(rules, i, { ...r, when: swap(r.when, j, x) }))} onRemove={() => onChange(swap(rules, i, { ...r, when: r.when.filter((_, k) => k !== j) }))} />)}
              <div className="flex flex-wrap items-center gap-3">
                {r.when.length < 12 && fields[0] && <Btn size="sm" variant="ghost" icon={Plus} onClick={() => onChange(swap(rules, i, { ...r, when: [...r.when, newCond(fields[0]!)] }))}>Add a condition</Btn>}
                {note?.(i) && <span className="text-[13px] text-muted">{note(i)}</span>}
              </div>
            </div>
          </li>
        ))}</ol>
      )}
      {rules.length < most && fields[0] && <Btn size="sm" variant="secondary" icon={Plus} onClick={() => onChange([...rules, { id: ruleId(), department: '', when: [newCond(fields[0]!)] }])}>{add}</Btn>}
    </div>
  )
}
