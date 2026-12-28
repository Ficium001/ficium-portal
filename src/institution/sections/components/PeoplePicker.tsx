/** Choose people from the bank: the ones chosen, each with a way out, and a list to add from. */
import { X } from 'lucide-react'
import { inputCls } from '@/institution/components/primitives'

/** can: whether they may do this work. */
interface Choice { id: string; name: string; team: string | null; can: boolean }

export function PeoplePicker({ label, people, on, onChange, cannot }: { label: string; cannot: string; people: Choice[]; on: string[]; onChange: (next: string[]) => void }) {
  const name = (id: string) => people.find((p) => p.id === id)?.name ?? 'Someone who has left'
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {on.map((id) => (
        <span key={id} className="inline-flex items-center gap-1 rounded-full bg-ficium/10 pl-2.5 pr-1 py-0.5 text-[13px] text-ink">
          {name(id)}
          <button type="button" aria-label={`Remove ${name(id)} from ${label.toLowerCase()}`} className="p-0.5 text-muted hover:text-red-600" onClick={() => onChange(on.filter((x) => x !== id))}><X className="w-3.5 h-3.5" /></button>
        </span>
      ))}
      <select aria-label={`Add to ${label.toLowerCase()}`} value="" className={`${inputCls.replace('w-full ', '')} max-w-[14rem] text-[13px]`} onChange={(e) => onChange([...on, e.target.value])}>
        <option value="" disabled>Add a person</option>
        {people.filter((p) => !on.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}{p.team ? `, ${p.team}` : ''}{p.can ? '' : ` (${cannot})`}</option>)}
      </select>
    </div>
  )
}
