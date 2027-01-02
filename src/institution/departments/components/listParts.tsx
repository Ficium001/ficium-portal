/** The department column and filters, the same on Requests and on Bids. A bank with one shared list sees neither. */
import { timeLeft } from '@/institution/bids/lib/bids'
import { Sub, optionsFrom, type Column } from '@/shared/ui/list/DataList'
import type { RequestDepartment } from '../departments'

interface Row { department?: RequestDepartment | null }

const holder = (d: RequestDepartment) => (d.mine ? 'You' : d.owner ?? 'Nobody yet')

export const departmentColumns = <T extends Row>(rows: readonly T[]): Column<T>[] => (!rows.some((r) => r.department) ? [] : [{
  key: 'department', label: 'Department', sort: (r) => (r.department ? `${r.department.name} ${holder(r.department)}` : null),
  cell: ({ department: d }) => (!d ? '—' : <>{d.name}<Sub>{holder(d)}{d.late ? <span className="font-semibold text-red-700">, late</span> : d.due_at ? `, answer in ${timeLeft(d.due_at).text.replace(/ left$/, '')}` : ''}</Sub></>),
}])

export const departmentFilters = <T extends Row>(rows: readonly T[]) => (!rows.some((r) => r.department) ? [] : [
  { key: 'department', label: 'Department', options: optionsFrom(rows, (r) => r.department?.name), test: (r: T, v: string) => r.department?.name === v },
  { key: 'whose', label: 'Whose', options: [{ value: 'mine', label: 'Mine' }, { value: 'free', label: 'Nobody’s yet' }, { value: 'late', label: 'Late' }],
    test: (r: T, v: string) => !!r.department && (v === 'mine' ? r.department.mine : v === 'free' ? !r.department.owner_id : r.department.late) },
])
