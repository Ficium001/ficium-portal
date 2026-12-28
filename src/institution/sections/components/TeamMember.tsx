/** Somebody in a section or a department: what waits for them, and saying that they are away or back. */
import { Btn, InlineAlert } from '@/institution/components/primitives'
import { locale } from '@/shared/lib/market'
import { useAway } from '../hooks'

const day = (s: string) => new Date(s).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })

export function TeamMember({ p }: { p: { id: string; name: string; away: boolean; until: string | null; waiting: number; head: boolean; checker?: boolean } }) {
  const away = useAway()
  return (
    <li className="flex flex-wrap items-center gap-2 py-1.5 text-[14px]">
      <span className="text-ink">{p.name}{(p.head || p.checker) && <span className="text-muted">, {p.head ? 'head' : 'checker'}</span>}</span>
      <span className="text-muted">{p.waiting} waiting{p.away ? `, away${p.until ? ` until ${day(p.until)}` : ''}` : ''}</span>
      <Btn size="sm" variant="ghost" className="ml-auto" loading={away.isPending} onClick={() => away.mutate({ member_id: p.id, away: !p.away, pass_on: !p.away })}>{p.away ? 'Is back' : 'Is away'}</Btn>
      {away.isError && <InlineAlert variant="error">{away.error.message}</InlineAlert>}
    </li>
  )
}
