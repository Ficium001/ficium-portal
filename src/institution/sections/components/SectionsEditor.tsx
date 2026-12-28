/**
 * SectionsEditor — the sections and who is in them, which requests each gets, who sees what, and working hours.
 * Try it on recent requests, then send it: nothing changes until a second person approves.
 */
import { useState, type ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, FlaskConical, Plus, Trash2 } from 'lucide-react'
import { Btn, FormField, InlineAlert, inputCls } from '@/institution/components/primitives'
import { ConditionRow, small, swap } from '@/institution/client-tiers/components/Conditions'
import { conditionWords, newCond, type Field } from '@/institution/client-tiers/lib/tiers'
import { formatAmount } from '@/shared/lib/format'
import { portalApi, PortalApiError } from '@/shared/lib/portalApi'
import {
  DAYS, GIVE, OFFER, SEE, TELL, newSection, removeSection, ruleId, toDraft, toPolicy,
  type Draft, type Person, type Policy, type Preview, type SetUp,
} from '../lib/sections'
import { PeoplePicker } from './PeoplePicker'

const message = (e: unknown) => (e instanceof PortalApiError ? e.message : 'That did not work. Please retry.')
type S = Draft['sections'][number]

function Pick<T extends string>({ label, value, choices, onChange, hint }: { label: string; value: T; choices: Record<T, string>; onChange: (v: T) => void; hint?: string }) {
  return (
    <FormField label={label} hint={hint}>
      <select className={inputCls} aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {(Object.entries(choices) as [T, string][]).map(([k, words]) => <option key={k} value={k}>{words}</option>)}
      </select>
    </FormField>
  )
}
const Check = ({ label, on, onChange }: { label: ReactNode; on: boolean; onChange: (v: boolean) => void }) => (
  <label className="flex items-center gap-2 text-[14px] text-ink"><input type="checkbox" className="w-4 h-4 accent-ficium" checked={on} onChange={(e) => onChange(e.target.checked)} />{label}</label>
)
const Hours = ({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) => (
  <input className={`${small} w-16 tabular-nums`} inputMode="numeric" aria-label={label} value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))} />
)

function SectionCard({ s, all, people, onChange, onRemove }: { s: S; all: S[]; people: Person[]; onChange: (s: S) => void; onRemove?: () => void }) {
  const set = (p: Partial<S>) => onChange({ ...s, ...p })
  const others = all.filter((x) => x.key !== s.key)
  const staff = people.map((p) => ({ ...p, can: p.prices }))
  const size = new Set([...s.people, ...s.heads]).size
  return (
    <details className="rounded-xl border border-line bg-white" open={!s.name}>
      <summary className="cursor-pointer px-4 py-3 text-[14px]">
        <span className="font-bold text-ink">{s.name || 'New section'}</span>
        <span className="text-muted"> · {size} {size === 1 ? 'person' : 'people'} · {GIVE[s.give].toLowerCase()}{s.auto ? '' : ' · no automatic offers'}</span>
      </summary>
      <div className="border-t border-line p-4 space-y-4">
        <div className="flex items-end gap-2 max-w-md">
          <div className="flex-1"><FormField label="Name"><input className={inputCls} aria-label="Section name" maxLength={40} value={s.name} onChange={(e) => set({ name: e.target.value })} /></FormField></div>
          {onRemove && <Btn size="sm" variant="ghost" icon={Trash2} onClick={onRemove}>Remove</Btn>}
        </div>
        <FormField label="Heads of section" hint="They see everything in it, give out requests and move them."><PeoplePicker label="Heads" cannot="can’t price offers" people={staff} on={s.heads} onChange={(heads) => set({ heads })} /></FormField>
        <FormField label="People"><PeoplePicker label="People" cannot="can’t price offers" people={staff} on={s.people} onChange={(p) => set({ people: p })} /></FormField>
        <div className="grid sm:grid-cols-2 gap-4">
          <Pick label="How requests are shared" value={s.give} choices={GIVE} onChange={(give) => set({ give })} />
          <Pick label="What its people see" value={s.see} choices={SEE} onChange={(see) => set({ see })} />
          <Pick label="Who makes the offer" value={s.offer} choices={OFFER} onChange={(offer) => set({ offer })} />
          <Pick label="Who hears of a new request" value={s.tell} choices={TELL} onChange={(tell) => set({ tell })} />
        </div>
        <Check label="Automatic offers can answer its requests" on={s.auto} onChange={(auto) => set({ auto })} />
        <div className="space-y-2">
          <Check label="A request can be late here" on={!!s.late} onChange={(on) => set({ late: on ? { hours: '8', move: false, more: '4', to: '' } : null })} />
          {s.late && (
            <div className="pl-6 space-y-2 text-[14px] text-ink">
              <div className="flex flex-wrap items-center gap-2">After <Hours label="Hours until late" value={s.late.hours} onChange={(hours) => set({ late: { ...s.late!, hours } })} /> hours without an answer, tell the head.</div>
              {others.length > 0 && <Check label="If there is still no answer, move it" on={s.late.move} onChange={(move) => set({ late: { ...s.late!, move } })} />}
              {s.late.move && (
                <div className="flex flex-wrap items-center gap-2 pl-6">After <Hours label="More hours until it moves" value={s.late.more} onChange={(more) => set({ late: { ...s.late!, more } })} /> more hours, to
                  <select className={small} aria-label="Move to" value={s.late.to} onChange={(e) => set({ late: { ...s.late!, to: e.target.value } })}>
                    <option value="" disabled>Choose a section</option>{others.map((x) => <option key={x.key} value={x.key}>{x.name || 'New section'}</option>)}
                  </select></div>
              )}
            </div>
          )}
        </div>
      </div>
    </details>
  )
}

function Rules({ d, fields, counts, onChange }: { d: Draft; fields: Field[]; counts?: number[]; onChange: (rules: Draft['rules']) => void }) {
  const move = (i: number, by: number) => { const r = [...d.rules]; const [x] = r.splice(i, 1); r.splice(i + by, 0, x!); onChange(r) }
  return (
    <div className="space-y-3">
      {d.rules.map((r, i) => {
        const set = (p: Partial<typeof r>) => onChange(swap(d.rules, i, { ...r, ...p }))
        return (
          <section key={r.id} aria-label={`Rule ${i + 1}`} className="rounded-xl border border-line bg-white p-4">
            <div className="flex flex-wrap items-center gap-2 mb-3 text-[14px]">
              <span className="font-bold text-ink">{i + 1}. Send to</span>
              <select className={small} aria-label="Section" value={r.section} onChange={(e) => set({ section: e.target.value })}>{d.sections.map((s) => <option key={s.key} value={s.key}>{s.name || 'New section'}</option>)}</select>
              <span className="text-muted">when all of this is true{counts && ` · ${counts[i] ?? 0} recent`}</span>
              <span className="ml-auto flex">
                <button type="button" aria-label={`Move rule ${i + 1} up`} disabled={i === 0} className="p-1.5 text-muted hover:text-ink disabled:opacity-30" onClick={() => move(i, -1)}><ArrowUp className="w-4 h-4" /></button>
                <button type="button" aria-label={`Move rule ${i + 1} down`} disabled={i === d.rules.length - 1} className="p-1.5 text-muted hover:text-ink disabled:opacity-30" onClick={() => move(i, 1)}><ArrowDown className="w-4 h-4" /></button>
                <button type="button" aria-label={`Remove rule ${i + 1}`} className="p-1.5 text-muted hover:text-red-600" onClick={() => onChange(d.rules.filter((x) => x.id !== r.id))}><Trash2 className="w-4 h-4" /></button>
              </span>
            </div>
            <div className="space-y-2">{r.when.map((c, j) => <ConditionRow key={j} c={c} fields={fields} onChange={(x) => set({ when: swap(r.when, j, x) })} onRemove={() => set({ when: r.when.filter((_, k) => k !== j) })} />)}</div>
            <Btn size="sm" variant="ghost" icon={Plus} className="mt-1" onClick={() => set({ when: [...r.when, newCond(fields[0]!)] })}>Add condition</Btn>
          </section>
        )
      })}
      <Btn size="sm" variant="secondary" icon={Plus} onClick={() => onChange([...d.rules, { id: ruleId(), section: d.sections[0]!.key, when: [newCond(fields[0]!)] }])}>Add rule</Btn>
    </div>
  )
}

function WhereTheyGo({ p }: { p: Preview }) {
  return (
    <div className="rounded-xl border border-line bg-white p-4 space-y-4" aria-live="polite">
      {!p.requests_checked ? <p className="text-[14px] text-muted">No request in the last {p.days} days to try it on yet.</p> : (
        <>
          <p className="text-[14px] font-semibold text-ink">Where the last {p.requests_checked} {p.requests_checked === 1 ? 'request' : 'requests'} would go ({p.days} days)</p>
          <ul className="space-y-2">
            {p.sections.map((s) => (
              <li key={s.key} className="grid grid-cols-[9rem_1fr_2.5rem] items-center gap-3 text-[13.5px]">
                <span className="truncate text-ink">{s.name}</span>
                <span className="h-2.5 rounded-full bg-ink/6"><span className="block h-full rounded-full bg-ficium" style={{ width: `${(100 * s.count) / p.requests_checked}%` }} /></span>
                <span className="text-right tabular-nums font-semibold">{s.count}</span>
              </li>
            ))}
          </ul>
          <ul className="space-y-1 text-[13.5px] text-ink/80">
            {p.sample.slice(0, 12).map((s) => <li key={s.request_id}><span className="font-semibold text-ink">{s.section}</span>: {s.product_label}, {formatAmount(Number(s.amount), s.currency)}. {s.rule ? `Rule ${s.rule}: ${s.met.map(conditionWords).join('; ')}` : 'No rule fits'}</li>)}
          </ul>
        </>
      )}
      {p.left_out.length > 0 && <InlineAlert variant="warning">They price offers today and are in no section: {p.left_out.join(', ')}.</InlineAlert>}
    </div>
  )
}

export function SectionsEditor({ state, start, onClose, onSent }: { state: SetUp; start: Policy; onClose: () => void; onSent: (pending: boolean) => void }) {
  const qc = useQueryClient()
  const [d, setD] = useState<Draft>(() => toDraft(start))
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [dayOff, setDayOff] = useState('')
  const preview = useMutation({ mutationFn: (policy: Policy) => portalApi.post<Preview>('/institution/sections/preview', { policy }), onError: (e) => setError(message(e)) })
  const send = useMutation({
    mutationFn: (policy: Policy) => portalApi.put<{ pending: boolean }>('/institution/sections', { policy, reason: reason.trim() || null }),
    onError: (e) => setError(message(e)),
    onSuccess: async (r) => { await qc.invalidateQueries(); onSent(r.pending) },
  })
  const set = (p: Partial<Draft>) => { setD({ ...d, ...p }); preview.reset() }
  const go = (how: (p: Policy) => void) => {
    setError(null)
    const p = toPolicy(d, state.fields)
    if (typeof p === 'string') setError(p); else how(p)
  }
  const h = d.hours

  return (
    <div className="space-y-8">
      <section aria-label="Sections" className="space-y-3">
        <h3 className="text-[15px] font-bold text-ink">1. Your sections and who is in them</h3>
        {d.sections.map((s, i) => (
          <SectionCard key={s.key} s={s} all={d.sections} people={state.people} onChange={(x) => set({ sections: swap(d.sections, i, x) })}
                       onRemove={d.sections.length > 1 ? () => { setD(removeSection(d, s.key)); preview.reset() } : undefined} />
        ))}
        {d.sections.length < 20 && <Btn size="sm" variant="secondary" icon={Plus} onClick={() => set({ sections: [...d.sections, newSection(d)] })}>Add section</Btn>}
      </section>

      <section aria-label="Which requests each gets" className="space-y-3">
        <div>
          <h3 className="text-[15px] font-bold text-ink">2. Which requests each gets</h3>
          <p className="text-[14px] text-muted mt-1 max-w-[68ch]">Read from the top. The first rule that fits decides. If something isn’t known, the condition isn’t true.</p>
        </div>
        <Rules d={d} fields={state.fields} counts={preview.data?.requests_checked ? preview.data.rules : undefined} onChange={(rules) => set({ rules })} />
        <div className="max-w-sm"><Pick label="Everything no rule fits goes to" value={d.default} choices={Object.fromEntries(d.sections.map((s) => [s.key, s.name || 'New section']))} onChange={(x) => set({ default: x })} /></div>
      </section>

      <section aria-label="Who sees what" className="space-y-3">
        <h3 className="text-[15px] font-bold text-ink">3. Who sees what</h3>
        <div className="grid sm:grid-cols-2 gap-4 max-w-3xl">
          <Pick label="People in no section see" value={d.others} onChange={(others) => set({ others })}
                choices={{ all: 'Every request', default: 'Only the section that takes the rest', none: 'No request' }} />
          <Pick label="Administrators" value={d.admins ? 'yes' : 'no'} onChange={(v) => set({ admins: v === 'yes' })} choices={{ yes: 'See every section', no: 'Like everyone else' }} />
          <Pick label="Who can move a request to another section" value={d.pass_on} onChange={(pass_on) => set({ pass_on })} choices={{ heads: 'Heads of section', anyone: 'Anyone in the section' }} />
          <Pick label="Once it is a deal" value={d.deals} onChange={(deals) => set({ deals })} hint="Whoever must act on a deal always sees it."
                choices={{ all: 'Everyone who works on deals sees it', section: 'Only the section sees it' }} />
        </div>
      </section>

      <section aria-label="Working hours" className="space-y-3">
        <h3 className="text-[15px] font-bold text-ink">4. When the clock runs</h3>
        <div className="max-w-sm"><Pick label="Hours to answer count" value={h ? 'work' : 'always'} choices={{ always: 'Day and night', work: 'In working hours only' }}
          onChange={(v) => set({ hours: v === 'work' ? { days: [1, 2, 3, 4, 5], from: '08:30', to: '16:30', closed: [] } : null })} /></div>
        {h && (
          <div className="space-y-3">
            <div role="group" aria-label="Working days" className="flex flex-wrap gap-1.5">
              {DAYS.map((x, i) => {
                const on = h.days.includes(i + 1)
                return <button key={x} type="button" aria-pressed={on} onClick={() => set({ hours: { ...h, days: on ? h.days.filter((y) => y !== i + 1) : [...h.days, i + 1].sort() } })}
                               className={`px-2.5 py-1 rounded-full text-[13px] border ${on ? 'bg-ficium text-white border-ficium' : 'bg-white text-ink border-line'}`}>{x}</button>
              })}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[14px]">
              From <input type="time" className={small} aria-label="From" value={h.from} onChange={(e) => set({ hours: { ...h, from: e.target.value } })} />
              to <input type="time" className={small} aria-label="To" value={h.to} onChange={(e) => set({ hours: { ...h, to: e.target.value } })} />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[14px]">
              Days off
              {h.closed.map((x) => <button key={x} type="button" aria-label={`Remove ${x}`} className="rounded-full bg-ink/6 px-2.5 py-1 text-[13px]" onClick={() => set({ hours: { ...h, closed: h.closed.filter((y) => y !== x) } })}>{x} ×</button>)}
              <input type="date" className={small} aria-label="Day off" value={dayOff} onChange={(e) => setDayOff(e.target.value)} />
              <Btn size="sm" variant="ghost" disabled={!dayOff || h.closed.includes(dayOff)} onClick={() => { set({ hours: { ...h, closed: [...h.closed, dayOff].sort() } }); setDayOff('') }}>Add</Btn>
            </div>
          </div>
        )}
      </section>

      <section aria-label="Try and send" className="space-y-3">
        <h3 className="text-[15px] font-bold text-ink">5. Try it, then send for approval</h3>
        <Btn variant="secondary" icon={FlaskConical} loading={preview.isPending} onClick={() => go((p) => preview.mutate(p))}>Try on recent requests</Btn>
        {preview.data && <WhereTheyGo p={preview.data} />}
        <div className="max-w-xl"><FormField label="Reason" hint="The person who approves reads it."><input className={inputCls} aria-label="Reason" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} /></FormField></div>
        {error && <InlineAlert variant="error">{error}</InlineAlert>}
        <div className="flex gap-2">
          <Btn loading={send.isPending} onClick={() => go((p) => send.mutate(p))}>Send for approval</Btn>
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
        </div>
      </section>
    </div>
  )
}
