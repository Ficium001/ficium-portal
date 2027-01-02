/** One person: their departments, what is open with them, and their sign-in. */
import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Btn, FormField, InlineAlert, Modal, StatusBadge, inputCls } from '@/institution/components/primitives'
import { portalApi } from '@/shared/lib/portalApi'
import { nameOf, useCases, useChangePerson, usePersonAct, type Department, type InDepartment, type Person } from '../departments'
import { Opens } from './AddPerson'
import { HandOver, openWords } from './HandOver'
import { RoleRows } from './RoleRows'

/** Sign-in state, read live from the sign-in service. */
export interface Login { available: boolean; exists?: boolean; enabled?: boolean; password_set?: boolean; authenticator_set?: boolean; invite_pending?: boolean }
export const loginText = (l: Login): string =>
  (!l.available ? 'Sign-in details unavailable right now' : !l.password_set ? 'Invited, no password set yet' : l.authenticator_set ? 'Password and authenticator set' : 'Password set, no authenticator yet')

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section aria-label={title} className="space-y-2.5 pt-4 border-t border-line"><h3 className="text-[14px] font-bold text-ink">{title}</h3>{children}</section>
)
const key = (xs: InDepartment[]) => xs.map((x) => `${x.key} ${x.role}`).sort().join()

export function PersonSheet({ p, departments, isAdmin, waits, onClose }: { p: Person; departments: Department[]; isAdmin: boolean; waits: boolean; onClose: () => void }) {
  const mine = p.departments.map((d) => ({ key: d.key, role: d.role }))
  const [on, setOn] = useState<InDepartment[]>(mine)
  const [reason, setReason] = useState('')
  const [who, setWho] = useState({ full_name: p.full_name ?? '', email: p.email })
  const [open, setOpen] = useState<'rename' | 'hand-over' | 'off' | null>(null)
  const [said, setSaid] = useState<string | null>(null)
  const change = useChangePerson(p.id), act = usePersonAct(p.id)
  const { data: has } = useCases(p.id, p.active)
  const { data: full } = useQuery({ queryKey: ['member-detail', p.id], queryFn: () => portalApi.get<{ login?: Login }>(`/members/${p.id}`) })
  const login = full?.login
  const manage = isAdmin && !p.is_primary_admin
  const sent = 'Sent. It takes effect when a second person approves it.'
  const ask = (b: Parameters<typeof act.mutate>[0], text = sent) => act.mutate(b, { onSuccess: (r) => { setSaid(r.message ?? text); setOpen(null) } })
  const renamed = { ...(who.full_name.trim() && who.full_name.trim() !== (p.full_name ?? '') ? { full_name: who.full_name.trim() } : {}), ...(who.email.trim() && who.email.trim() !== p.email ? { email: who.email.trim() } : {}) }

  return (
    <Modal open onClose={onClose} title={nameOf(p)} width="max-w-xl">
      <div className="space-y-4 text-[14px] text-ink">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <StatusBadge status={p.active ? 'active' : 'inactive'} />
          <span>{p.email}</span>
          {(p.is_admin || p.away) && <span className="text-muted">{[p.is_primary_admin ? 'First administrator' : p.is_admin && 'Administrator', p.away && 'Away'].filter(Boolean).join(', ')}</span>}
        </div>
        {login && <p className="text-muted -mt-2">{loginText(login)}</p>}
        {said && <InlineAlert variant="success" onDismiss={() => setSaid(null)}>{said}</InlineAlert>}
        {waits && !said && <InlineAlert variant="warning">A change to this person waits for a second person.</InlineAlert>}
        {act.isError && <InlineAlert variant="error" onDismiss={act.reset}>{act.error.message}</InlineAlert>}

        {p.active && (
          <Part title="Departments">
            {p.is_admin && <p className="text-muted">An administrator opens everything. A department adds its work, and what they sign off.</p>}
            <RoleRows add="Add a department" all={departments.map((d) => ({ id: d.key, name: d.name }))} on={on.map((x) => ({ id: x.key, role: x.role }))} onChange={(next) => setOn(next.map((x) => ({ key: x.id, role: x.role })))} />
            {!p.is_admin && <Opens all={departments} on={on} />}
            {key(on) !== key(mine) && (
              <div className="space-y-2.5">
                <FormField label="Why"><input className={inputCls} aria-label="Why" maxLength={500} placeholder="Optional. Whoever approves it reads this." value={reason} onChange={(e) => setReason(e.target.value)} /></FormField>
                {change.isError && <InlineAlert variant="error">{change.error.message}</InlineAlert>}
                <div className="flex gap-2">
                  <Btn size="sm" loading={change.isPending} onClick={() => change.mutate({ departments: on, reason: reason.trim() || undefined }, { onSuccess: () => { setOn(mine); setReason(''); setSaid(sent) } })}>Send for approval</Btn>
                  <Btn size="sm" variant="ghost" onClick={() => { change.reset(); setOn(mine) }}>Undo</Btn>
                </div>
              </div>
            )}
          </Part>
        )}

        {has && (
          <Part title="Open with them">
            {open === 'hand-over' ? <HandOver id={p.id} onDone={() => setOpen(null)} onCancel={() => setOpen(null)} /> : (
              <div className="flex flex-wrap items-center gap-3"><span>{openWords(has) || 'Nothing now'}</span>{openWords(has) && <Btn size="sm" variant="secondary" onClick={() => setOpen('hand-over')}>Hand over</Btn>}</div>
            )}
          </Part>
        )}

        {manage && (
          <Part title="Account">
            {open === 'rename' ? (
              <div className="space-y-3">
                <FormField label="Name"><input className={inputCls} aria-label="Name" maxLength={140} value={who.full_name} onChange={(e) => setWho({ ...who, full_name: e.target.value })} /></FormField>
                <FormField label="Work email" hint="They sign in with it."><input className={inputCls} type="email" aria-label="Work email" maxLength={255} value={who.email} onChange={(e) => setWho({ ...who, email: e.target.value })} /></FormField>
                <div className="flex gap-2"><Btn size="sm" disabled={Object.keys(renamed).length === 0} loading={act.isPending} onClick={() => ask({ what: 'rename', ...renamed })}>Send for approval</Btn><Btn size="sm" variant="ghost" onClick={() => setOpen(null)}>Cancel</Btn></div>
              </div>
            ) : open === 'off' ? (
              <div className="space-y-3">
                <p>{p.active ? `${nameOf(p)} can no longer sign in.${has && openWords(has) ? ' What is open with them goes back to their departments. To choose who gets it, hand it over first.' : ''}` : `${nameOf(p)} can sign in again${p.departments.length ? ', in the same departments as before' : ''}.`}</p>
                <div className="flex gap-2"><Btn size="sm" variant={p.active ? 'danger' : 'primary'} loading={act.isPending} onClick={() => ask({ what: p.active ? 'deactivate' : 'reactivate' })}>Send for approval</Btn><Btn size="sm" variant="ghost" onClick={() => setOpen(null)}>Cancel</Btn></div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {p.active && login?.available && login.password_set === false && <Btn size="sm" variant="secondary" loading={act.isPending} onClick={() => ask({ what: 'resend-invite' })}>Send the invitation again</Btn>}
                {p.active && <Btn size="sm" variant="secondary" onClick={() => setOpen('rename')}>Change name or email</Btn>}
                {p.active && login?.password_set !== false && <Btn size="sm" variant="secondary" loading={act.isPending} onClick={() => ask({ what: 'reset-password' }, 'Sent. When a second person approves, they get an email to set a new password.')}>Reset password</Btn>}
                <Btn size="sm" variant="ghost" className={p.active ? 'text-red-700!' : ''} onClick={() => setOpen('off')}>{p.active ? 'Switch off access' : 'Switch access back on'}</Btn>
              </div>
            )}
          </Part>
        )}
      </div>
    </Modal>
  )
}
