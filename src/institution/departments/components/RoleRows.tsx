/** Who does what where: the people of a department, or the departments of a person. Each with a role, a way out, and a list to add from. */
import { X } from 'lucide-react'
import { small } from '@/institution/client-tiers/components/Conditions'
import { ROLE, ROLES, ROLE_ABOUT, type Role } from '../departments'

interface Row { id: string; role: Role }

export function RoleRows({ all, on, onChange, add }: {
  all: { id: string; name: string; note?: string }[]; on: Row[]; onChange: (next: Row[]) => void; add: string
}) {
  const left = all.filter((x) => !on.some((o) => o.id === x.id))
  const of = (id: string) => all.find((x) => x.id === id)
  const name = (id: string) => of(id)?.name ?? 'Someone who has left'
  return (
    <div className="space-y-2">
      {on.length > 0 && (
        <ul className="rounded-xl border border-line divide-y divide-line">
          {on.map((o) => (
            <li key={o.id} className="flex items-center gap-2 pl-3 pr-1.5 py-1.5 text-[14px]">
              <span className="flex-1 min-w-0 text-ink">{name(o.id)}{of(o.id)?.note && <span className="block text-[13px] text-muted">{of(o.id)!.note}</span>}</span>
              <select className={`${small} text-[13.5px]`} aria-label={`What ${name(o.id)} does`} value={o.role}
                      onChange={(e) => onChange(on.map((x) => (x.id === o.id ? { ...x, role: e.target.value as Role } : x)))}>
                {ROLES.map((r) => <option key={r} value={r}>{ROLE[r]}</option>)}
              </select>
              <button type="button" aria-label={`Remove ${name(o.id)}`} className="p-2 text-muted hover:text-red-600" onClick={() => onChange(on.filter((x) => x.id !== o.id))}><X className="w-4 h-4" /></button>
            </li>
          ))}
        </ul>
      )}
      {left.length > 0 && (
        <select className={`${small} w-full sm:w-auto text-[13.5px]`} aria-label={add} value="" onChange={(e) => onChange([...on, { id: e.target.value, role: 'works' }])}>
          <option value="" disabled>{add}</option>
          {left.map((x) => <option key={x.id} value={x.id}>{x.name}{x.note ? `, ${x.note}` : ''}</option>)}
        </select>
      )}
      <details className="text-[13px] text-muted">
        <summary className="cursor-pointer">What each one may do</summary>
        <dl className="mt-1.5 space-y-1">{ROLES.map((r) => <div key={r}><dt className="inline font-semibold text-ink">{ROLE[r]}: </dt><dd className="inline">{ROLE_ABOUT[r]}</dd></div>)}</dl>
      </details>
    </div>
  )
}
