/**
 * Pick one or more colleagues by name. Type to narrow the list, Enter to add the highlighted
 * person, Backspace to take the last one off. Only people who can work on deals are listed.
 */
import { useId, useState, type KeyboardEvent } from 'react'
import { Check, X } from 'lucide-react'
import { usePeople, type Person } from '../api'

export function PeoplePicker({ label, value, onChange, single = false }: {
  label: string
  value: string[]
  onChange: (ids: string[]) => void
  /** One person: a new choice replaces the last. */
  single?: boolean
}) {
  const id = useId()
  const { data: people = [], isLoading, isError } = usePeople()
  const [q, setQ] = useState('')
  const [at, setAt] = useState(0)
  const found = people.filter((p) => `${p.name} ${p.team ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()))
  const active = Math.min(at, Math.max(found.length - 1, 0))
  const chosen = value.map((v) => people.find((p) => p.id === v)).filter((p): p is Person => !!p)

  const toggle = (p: Person) => {
    onChange(value.includes(p.id) ? value.filter((v) => v !== p.id) : single ? [p.id] : [...value, p.id])
    setQ('')
    setAt(0)
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (found.length) setAt((active + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (found[active]) toggle(found[active])
    } else if (e.key === 'Backspace' && !q && value.length) onChange(value.slice(0, -1))
  }

  return (
    <div>
      <label htmlFor={id} className="block text-[13px] font-semibold text-ink mb-1.5">{label}</label>
      <div className="rounded-lg border border-ink/15 focus-within:border-ficium focus-within:ring-2 focus-within:ring-ficium/20">
        <div className="flex flex-wrap items-center gap-1.5 px-2 py-1.5">
          {chosen.map((p) => (
            <span key={p.id} className="inline-flex items-center gap-1 h-7 pl-2.5 pr-1 rounded-md bg-ficium/8 text-ficium-deep text-[13.5px] font-semibold">
              {p.name}
              <button type="button" aria-label={`Remove ${p.name}`} onClick={() => toggle(p)} className="p-0.5 rounded hover:bg-ficium/15 focus-visible:outline-2 focus-visible:outline-ficium"><X className="w-3.5 h-3.5" aria-hidden /></button>
            </span>
          ))}
          <input id={id} role="combobox" aria-expanded aria-controls={`${id}l`} aria-activedescendant={found[active] ? `${id}${found[active].id}` : undefined}
            autoComplete="off" value={q} onChange={(e) => { setQ(e.target.value); setAt(0) }} onKeyDown={onKey}
            placeholder={chosen.length ? '' : 'Type a name'} className="flex-1 min-w-28 h-7 px-1 bg-transparent text-[14px] text-ink outline-hidden placeholder:text-muted/60" />
        </div>
        <ul id={`${id}l`} role="listbox" aria-label={label} aria-multiselectable={!single} className="max-h-44 overflow-y-auto overscroll-contain border-t border-line py-1">
          {found.map((p, n) => {
            const on = value.includes(p.id)
            return (
              <li key={p.id} id={`${id}${p.id}`} role="option" aria-selected={on} onClick={() => toggle(p)} onMouseMove={() => setAt(n)}
                className={`flex items-center gap-2 px-3 py-2 text-[14px] cursor-pointer ${n === active ? 'bg-rail' : ''}`}>
                <span className="min-w-0 flex-1 truncate"><span className="font-medium text-ink">{p.name}{p.is_me && ' (me)'}</span>{p.team && <span className="text-muted">, {p.team}</span>}</span>
                {on && <Check className="w-4 h-4 text-ficium shrink-0" aria-hidden />}
              </li>
            )
          })}
          {found.length === 0 && (
            <li role="presentation" className="px-3 py-2.5 text-[13.5px] text-muted">
              {isLoading ? 'Loading your colleagues.' : isError ? 'Your colleagues could not be loaded. Try again shortly.'
                : 'Nobody by that name can work on deals. An administrator can give them access to Deals under Team and groups.'}
            </li>
          )}
        </ul>
      </div>
    </div>
  )
}
