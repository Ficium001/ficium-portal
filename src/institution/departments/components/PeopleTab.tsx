/** Everyone in the bank, and what they do where. */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Users } from 'lucide-react'
import { Btn, EmptyState, InlineAlert, StatusBadge } from '@/institution/components/primitives'
import { locale } from '@/shared/lib/market'
import { useIsAdmin, useMyAccess } from '@/shared/hooks/useMyAccess'
import { DataList, Sub } from '@/shared/ui/list/DataList'
import { ROLE, ROLES, inNoDepartment, inWords, nameOf, useDepartments, usePeopleWaiting, type Person } from '../departments'
import { AddPerson } from './AddPerson'
import { PersonSheet } from './PersonSheet'

const NONE = '@none', ADMIN = '@admin'
const does = (p: Person) => [...(p.is_admin ? ['Administrator'] : []), ...p.departments.map(inWords)].join(', ')

export function PeopleTab({ people, loading }: { people: Person[]; loading: boolean }) {
  const isAdmin = useIsAdmin()
  const { data: me } = useMyAccess()
  const { data: setUp } = useDepartments()
  const { data: waiting = [] } = usePeopleWaiting()
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const departments = setUp?.departments ?? []
  const waits = new Set(waiting.map((a) => a.payload?.member_id))
  const person = people.find((p) => p.id === open)
  const can = !!me && me.member_role !== 'viewer'
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="text-[14px] text-muted max-w-[62ch]">Everyone who can sign in, and what each of them does.</p>
        {can && departments.length > 0 && <Btn size="sm" icon={Plus} onClick={() => { setDone(null); setAdding(true) }}>Add a person</Btn>}
      </div>
      {done && <InlineAlert variant="success" onDismiss={() => setDone(null)}>{done}</InlineAlert>}
      {waiting.length > 0 && <InlineAlert variant="warning">{waiting.length === 1 ? 'A change to people waits' : `${waiting.length} changes to people wait`} for a second person. <Link to="/inbox?section=internal" className="font-semibold underline">Open approvals</Link></InlineAlert>}
      {can && setUp && departments.length === 0 && <InlineAlert variant="info">Add a department first. It decides what a person opens.</InlineAlert>}

      <DataList id="people" label="People" items={people} loading={loading} rowKey={(p) => p.id} onOpen={(p) => setOpen(p.id)} quiet={(p) => !p.active} initialSort={{ key: 'name', dir: 'asc' }}
        search={(p) => `${nameOf(p)} ${p.email} ${does(p)}`} searchHint="Search people"
        filters={[
          { key: 'department', label: 'Department', options: [...departments.map((d) => ({ value: d.key, label: d.name })), { value: NONE, label: 'None' }],
            test: (p, v) => (v === NONE ? inNoDepartment(p) : p.departments.some((d) => d.key === v)) },
          { key: 'role', label: 'Role', options: [...ROLES.map((r) => ({ value: r, label: ROLE[r] })), { value: ADMIN, label: 'Administrator' }], test: (p, v) => (v === ADMIN ? p.is_admin : p.departments.some((d) => d.role === v)) },
          { key: 'status', label: 'Status', options: [{ value: 'on', label: 'Active' }, { value: 'away', label: 'Away' }, { value: 'off', label: 'Switched off' }], test: (p, v) => (v === 'off' ? !p.active : p.active && (v === 'on' || p.away)) },
        ]}
        columns={[
          { key: 'name', label: 'Person', sort: nameOf, cell: (p) => <>{nameOf(p)}{p.full_name?.trim() && <Sub>{p.email}</Sub>}</> },
          { key: 'does', label: 'Departments', sort: does, cell: (p) => <>{does(p) || (p.active ? <span className="font-semibold text-amber-800">None yet</span> : '—')}{waits.has(p.id) && <Sub>A change waits</Sub>}</> },
          { key: 'status', label: 'Status', sort: (p) => (p.active ? 0 : 1), cell: (p) => (p.active && p.away ? 'Away' : <StatusBadge status={p.active ? 'active' : 'inactive'} />) },
          { key: 'since', label: 'Since', sort: (p) => p.created_at, cell: (p) => new Date(p.created_at).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }) },
        ]}
        empty={<EmptyState icon={Users} title="Nobody here yet" description="Add the first person. They get an email to set their password." />} />

      {adding && <AddPerson departments={departments} onClose={() => setAdding(false)} onSent={(said) => { setAdding(false); setDone(said) }} />}
      {person && <PersonSheet key={person.id} p={person} departments={departments} isAdmin={isAdmin} waits={waits.has(person.id)} onClose={() => setOpen(null)} />}
    </div>
  )
}
