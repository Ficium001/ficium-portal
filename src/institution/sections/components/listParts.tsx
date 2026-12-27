/** The section column and filters, the same on Requests and on Bids. A bank without sections sees neither. */
 
import { timeLeft } from '@/institution/bids/lib/bids'
import { Sub, optionsFrom, type Column } from '@/shared/ui/list/DataList'
import type { RequestSection } from '../lib/sections'

interface Row { section?: RequestSection | null }

const holder = (s: RequestSection) => (s.mine ? 'You' : s.owner ?? 'Nobody yet')

export const sectionColumns = <T extends Row>(rows: readonly T[]): Column<T>[] => (!rows.some((r) => r.section) ? [] : [{
  key: 'section', label: 'Section', sort: (r) => (r.section ? `${r.section.name} ${holder(r.section)}` : null),
  cell: ({ section: s }) => (!s ? '—' : <>{s.name}<Sub>{holder(s)}{s.late ? <span className="font-semibold text-red-700">, late</span> : s.due_at ? `, answer in ${timeLeft(s.due_at).text.replace(/ left$/, '')}` : ''}</Sub></>),
}])

export const sectionFilters = <T extends Row>(rows: readonly T[]) => (!rows.some((r) => r.section) ? [] : [
  { key: 'section', label: 'Section', options: optionsFrom(rows, (r) => r.section?.name), test: (r: T, v: string) => r.section?.name === v },
  { key: 'whose', label: 'Whose', options: [{ value: 'mine', label: 'Mine' }, { value: 'free', label: 'Nobody’s yet' }, { value: 'late', label: 'Late' }],
    test: (r: T, v: string) => !!r.section && (v === 'mine' ? r.section.mine : v === 'free' ? !r.section.owner_id : r.section.late) },
])
