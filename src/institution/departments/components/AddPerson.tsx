/** One form and one approval: who they are, and what they do in which departments. */
import { useState, type FormEvent } from 'react'
import { Btn, FormField, InlineAlert, Modal, inputCls } from '@/institution/components/primitives'
import { opensWords, useAddPerson, type Department, type InDepartment } from '../departments'
import { RoleRows } from './RoleRows'

/** What the departments chosen here come to. */
export function Opens({ all, on }: { all: Department[]; on: InDepartment[] }) {
  if (!on.length) return null
  const onlyLooks = on.every((x) => x.role === 'looks')
  return <p className="text-[13.5px] text-muted"><span className="font-semibold text-ink">{onlyLooks ? 'Sees, and changes nothing: ' : 'Opens: '}</span>{opensWords(all, on) || 'nothing yet'}.</p>
}

export function AddPerson({ departments, onClose, onSent }: { departments: Department[]; onClose: () => void; onSent: (said: string) => void }) {
  const add = useAddPerson()
  const [p, setP] = useState({ first_name: '', last_name: '', email: '' })
  const [on, setOn] = useState<InDepartment[]>([])
  const ready = p.first_name.trim() !== '' && /^\S+@\S+\.\S+$/.test(p.email.trim()) && on.length > 0
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (ready) add.mutate({ ...p, departments: on }, { onSuccess: () => onSent(`Sent. When a second person approves, ${p.first_name.trim()} gets an email to set a password.`) })
  }
  const box = (key: keyof typeof p, label: string, type = 'text') => (
    <FormField label={label} required={key !== 'last_name'}><input className={inputCls} type={type} aria-label={label} autoComplete="off" maxLength={key === 'email' ? 255 : 70} value={p[key]} onChange={(e) => setP({ ...p, [key]: e.target.value })} /></FormField>
  )
  return (
    <Modal open onClose={onClose} title="Add a person">
      <form className="space-y-4" onSubmit={submit}>
        <div className="grid grid-cols-2 gap-3">{box('first_name', 'First name')}{box('last_name', 'Last name')}</div>
        {box('email', 'Work email', 'email')}
        <FormField label="Departments" required hint={on.length ? undefined : 'They decide what the person opens, what work they get and what they sign off.'}>
          <RoleRows add="Add a department" all={departments.map((d) => ({ id: d.key, name: d.name }))} on={on.map((x) => ({ id: x.key, role: x.role }))} onChange={(next) => setOn(next.map((x) => ({ key: x.id, role: x.role })))} />
        </FormField>
        <Opens all={departments} on={on} />
        {add.isError && <InlineAlert variant="error">{add.error.message}</InlineAlert>}
        <div className="flex gap-2"><Btn type="submit" disabled={!ready} loading={add.isPending}>Send for approval</Btn><Btn variant="ghost" onClick={onClose}>Cancel</Btn></div>
      </form>
    </Modal>
  )
}
