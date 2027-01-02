/** One department: who is in it, what they open, and how its work is shared out. Nothing is sent from here: it is kept with
    the other changes, and they go together. */
import { useState, type ReactNode } from 'react'
import { Btn, Fold, FormField, InlineAlert, inputCls } from '@/institution/components/primitives'
import { Chips, small } from '@/institution/client-tiers/components/Conditions'
import { hoursWords, useHours } from '@/institution/settings/lib/workCalendar'
import { useMyInstitution } from '@/institution/hooks/useInstitution'
import { MODULE_ENTITLEMENT_KEY } from '@/shared/lib/modules'
import { GIVE, OFFER, PAGES, SEE, TELL, nameOf, pageName, type Department, type Person, type SetUp } from '../departments'
import { RoleRows } from './RoleRows'

function Choose<K extends string>({ label, hint, value, from, onChange }: { label: string; hint?: string; value: K; from: Record<K, string>; onChange: (v: K) => void }) {
  return (
    <FormField label={label} hint={hint}>
      <select className={inputCls} aria-label={label} value={value} onChange={(e) => onChange(e.target.value as K)}>
        {(Object.keys(from) as K[]).map((k) => <option key={k} value={k}>{from[k]}</option>)}
      </select>
    </FormField>
  )
}
function Part({ title, about, children }: { title: string; about?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="space-y-3">
      <div><h3 className="text-[15px] font-bold text-ink">{title}</h3>{about && <p className="text-[13.5px] text-muted mt-0.5 max-w-[68ch]">{about}</p>}</div>
      {children}
    </section>
  )
}

const inRange = (s: string) => /^\d+$/.test(s.trim()) && Number(s) >= 1 && Number(s) <= 240

export function DepartmentForm({ start, state, others, people, onKeep, onCancel, onRemove }: {
  start: Department; state: SetUp; others: Department[]; people: Person[]
  onKeep: (d: Department) => void; onCancel: () => void; onRemove?: () => void
}) {
  const [d, setD] = useState(start)
  const set = (part: Partial<Department>) => setD((was) => ({ ...was, ...part }))
  const [late, setLate] = useState({ on: !!start.late, hours: String(start.late?.hours ?? 24), move: !!start.late?.then, more: String(start.late?.then?.hours ?? 24), to: start.late?.then?.to ?? '' })
  const [error, setError] = useState<string | null>(null)
  const open = useHours()
  const { data: bank } = useMyInstitution()
  const has = (key: string) => { const e = MODULE_ENTITLEMENT_KEY[key]; return !e || d.opens.includes(key) || (bank?.modules ?? []).includes(e) }
  const requests = d.opens.includes('inst:marketplace'), deals = d.opens.includes('inst:pipeline')
  const takers = others.filter((o) => o.opens.includes('inst:marketplace'))

  const keep = () => {
    const name = d.name.trim()
    if (!name) return setError('Give the department a name.')
    if (others.some((o) => o.name.trim().toLowerCase() === name.toLowerCase())) return setError(`There is already a department called ${name}.`)
    if (d.products?.length === 0) return setError('Choose its products, or every product.')
    if (late.on && requests && (!inRange(late.hours) || (late.move && (!inRange(late.more) || !late.to)))) return setError('Late requests: give the hours, from 1 to 240, and the department they move to.')
    onKeep({ ...d, late: late.on && requests ? { hours: Number(late.hours), then: late.move ? { hours: Number(late.more), to: late.to } : null } : null })
  }

  return (
    <form className="space-y-8" onSubmit={(e) => { e.preventDefault(); keep() }}>
      <div className="grid sm:grid-cols-2 gap-4">
        <FormField label="Name" required><input className={inputCls} aria-label="Name" maxLength={40} placeholder="e.g. Retail banking" value={d.name} onChange={(e) => set({ name: e.target.value })} /></FormField>
        <FormField label="What it does"><input className={inputCls} aria-label="What it does" maxLength={200} placeholder="e.g. Loans and deposits for people" value={d.about} onChange={(e) => set({ about: e.target.value })} /></FormField>
      </div>

      <Part title="Its people" about="Somebody can be in more than one department, with another role in each.">
        <RoleRows add="Add a person" on={d.people} onChange={(next) => set({ people: next })}
                  all={people.filter((p) => p.active || d.people.some((x) => x.id === p.id)).map((p) => ({ id: p.id, name: nameOf(p), note: p.is_admin ? 'administrator' : undefined }))} />
      </Part>

      <Part title="What its people open" about="Everybody in it opens these. Checkers and heads also approve offers, where the department makes them.">
        {PAGES.map(([title, keys]) => {
          const mine = keys.filter(has)
          return mine.length > 0 && (
            <div key={title}><p className="text-[13px] font-semibold text-muted mb-1.5">{title}</p>
              <Chips label={title} name={pageName} all={mine} on={d.opens} onChange={(next) => set({ opens: [...d.opens.filter((k) => !mine.includes(k)), ...next] })} /></div>
          )
        })}
      </Part>

      {(requests || deals) && state.products.length > 0 && (
        <Part title="Its products">
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-[14px]">
            {[[true, 'Every product'], [false, 'Only some']].map(([all, label]) => (
              <label key={String(label)} className="flex items-center gap-2"><input type="radio" name="products" className="accent-ficium" checked={(d.products === null) === all}
                onChange={() => set({ products: all ? null : [] })} />{label}</label>
            ))}
          </div>
          {d.products && <Chips label="Its products" all={[...state.products.map((p) => p.id), ...d.products.filter((x) => !state.products.some((p) => p.id === x))]} on={d.products}
            name={(x) => state.products.find((p) => p.id === x)?.label ?? 'A product you no longer offer'} onChange={(products) => set({ products })} />}
        </Part>
      )}

      {(requests || deals) && (!state.shares_work ? (
        <p className="text-[13.5px] text-muted max-w-[68ch]">Whoever is free takes its work. To send requests and steps of deals to departments and people, with time limits, ask Ficium for Work sharing.</p>
      ) : (
        <Fold title="How its work is shared out" note={GIVE[d.give]} open={d.give !== 'open' || d.see !== 'bank' || !!d.late}>
          <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <Choose label="New work" value={d.give} from={GIVE} onChange={(give) => set({ give })} />
              <Choose label="Who is told about it" value={d.tell} from={TELL} onChange={(tell) => set({ tell })} />
              <Choose label={deals ? 'Who sees its requests and deals' : 'Who sees its requests'} value={d.see} from={SEE} onChange={(see) => set({ see })} />
              {requests && <Choose label="Who makes the offer" value={d.offer} from={OFFER} onChange={(offer) => set({ offer })} />}
            </div>
            {requests && (
              <div className="space-y-2.5 text-[14px] text-ink">
                <label className="flex items-start gap-2"><input type="checkbox" className="mt-1 accent-ficium" checked={d.auto} onChange={(e) => set({ auto: e.target.checked })} />Automatic offers may answer its requests</label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-2"><input type="checkbox" className="accent-ficium" checked={late.on} onChange={(e) => setLate({ ...late, on: e.target.checked })} />Tell the head when a request has no offer after</label>
                  <input className={`${small} w-16`} inputMode="numeric" aria-label="Hours until a request is late" value={late.hours} disabled={!late.on} onChange={(e) => setLate({ ...late, hours: e.target.value })} /> hours
                </div>
                {late.on && takers.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 sm:pl-6">
                    <label className="flex items-center gap-2"><input type="checkbox" className="accent-ficium" checked={late.move} onChange={(e) => setLate({ ...late, move: e.target.checked })} />and move it to</label>
                    <select className={small} aria-label="Department it moves to" value={late.to} disabled={!late.move} onChange={(e) => setLate({ ...late, to: e.target.value })}>
                      <option value="" disabled>Choose a department</option>{takers.map((o) => <option key={o.key} value={o.key}>{o.name}</option>)}
                    </select> after
                    <input className={`${small} w-16`} inputMode="numeric" aria-label="More hours until it moves" value={late.more} disabled={!late.move} onChange={(e) => setLate({ ...late, more: e.target.value })} /> more hours
                  </div>
                )}
                {late.on && <p className="text-[13px] text-muted sm:pl-6">{open ? `Counted in your working hours: ${hoursWords(open)}.` : 'Counted day and night.'} A client’s own deadline still holds.</p>}
              </div>
            )}
          </div>
        </Fold>
      ))}

      {error && <InlineAlert variant="error">{error}</InlineAlert>}
      <div className="flex flex-wrap gap-2">
        <Btn type="submit">Done</Btn>
        <Btn variant="ghost" onClick={onCancel}>Cancel</Btn>
        {onRemove && <Btn variant="ghost" className="ml-auto text-red-700!" onClick={onRemove}>Remove this department</Btn>}
      </div>
    </form>
  )
}
