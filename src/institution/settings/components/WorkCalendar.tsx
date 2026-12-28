/**
 * Setup › Working hours: the days and hours the bank works, and its days off. Every deadline counts only that time.
 * Public holidays come by themselves, for the bank's country; the bank can move one, work it, or add days of its own.
 * GET / PUT /institution/work-calendar. Admins only; a change needs a second person.
 */
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { Btn, InlineAlert } from '@/institution/components/primitives'
import { small } from '@/institution/client-tiers/components/Conditions'
import { portalApi } from '@/shared/lib/portalApi'
import { getTokenPayload } from '@/shared/lib/ficiumAuth'
import { CALENDAR_KEY, CALENDAR_URL, DAYS, USUAL, comingHolidays, dayLength, dayOffWords, daysOff, hoursWords, useCalendarState, type Calendar, type CalendarState, type Hours } from '../lib/workCalendar'

/** Days off read the same whatever order they were added in. */
const said = (c: Hours) => JSON.stringify(c && { ...c, closed: daysOff(c), changes: Object.entries(c.changes).sort(([a], [b]) => a.localeCompare(b)) })
const count = (n: number) => (n === 1 ? '1 day off of your own' : `${n} days off of your own`)
const without = <T,>(o: Record<string, T>, key: string) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== key))

function wrong(c: Hours): string | null {
  if (!c) return null
  if (c.days.length === 0) return 'Choose at least one working day.'
  if (!c.from || !c.to || dayLength(c) < 1) return 'The working day must end an hour or more after it starts.'
  if (Object.values(c.changes).includes('')) return 'Choose the other day for the public holiday you moved.'
  return null
}

export function WorkCalendar() {
  const qc = useQueryClient()
  const { data, isError } = useCalendarState()
  const [draft, setDraft] = useState<{ calendar: Hours } | null>(null)
  const save = useMutation({
    mutationFn: (calendar: Hours) => portalApi.put<CalendarState>(CALENDAR_URL, { calendar }),
    onSuccess: (s) => { qc.setQueryData(CALENDAR_KEY, s); setDraft(null) },
  })
  if (isError) return <InlineAlert variant="error">Your working hours could not be loaded. Please refresh.</InlineAlert>
  if (!data) return null
  const isAdmin = getTokenPayload()?.user_role === 'institution_admin'
  const problem = draft && wrong(draft.calendar)
  const next = data.pending?.calendar

  return (
    <div className="space-y-4">
      {data.pending && (
        <InlineAlert variant="warning">
          Waiting for a second person to approve: {hoursWords(next ?? null)}{next && `, ${next.public ? 'public holidays off' : 'public holidays worked'}${daysOff(next).length ? `, ${count(daysOff(next).length)}` : ''}`}. Until then nothing changes.
        </InlineAlert>
      )}
      {!draft ? (
        <section aria-label="Working hours" className="rounded-xl border border-line bg-white px-5 py-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display font-bold text-[15px] text-ink">{hoursWords(data.calendar)}</h2>
              <p className="text-[13.5px] text-muted mt-0.5">{data.calendar
                ? 'A stage with 2 days gets 2 working days. Nights, weekends and days off don’t count.'
                : 'Nights, weekends and holidays count: a stage with 1 day that starts on Friday afternoon is late on Saturday.'}</p>
            </div>
            {isAdmin && !data.pending && <Btn size="sm" variant="secondary" onClick={() => { save.reset(); setDraft({ calendar: data.calendar ?? USUAL }) }}>{data.calendar ? 'Change' : 'Set working hours'}</Btn>}
          </div>
          {data.calendar && <><Holidays c={data.calendar} state={data} /><Own c={data.calendar} /></>}
        </section>
      ) : (
        <section aria-label="Change working hours" className="rounded-xl border border-ficium/40 bg-white px-5 py-4 space-y-5">
          <fieldset className="space-y-2">
            <legend className="text-[13.5px] font-semibold text-ink mb-1.5">Deadlines count</legend>
            <label className="flex items-center gap-2 text-[14px]"><input type="radio" name="when" className="w-4 h-4 accent-ficium" checked={!!draft.calendar} onChange={() => setDraft({ calendar: data.calendar ?? USUAL })} />In our working hours</label>
            <label className="flex items-center gap-2 text-[14px]"><input type="radio" name="when" className="w-4 h-4 accent-ficium" checked={!draft.calendar} onChange={() => setDraft({ calendar: null })} />Day and night, every day</label>
          </fieldset>
          {draft.calendar && <Form c={draft.calendar} state={data} onChange={(calendar) => setDraft({ calendar })} />}
          <p className="text-[13.5px] text-muted">Deals under way get new deadlines as soon as this is approved.</p>
          {(problem || save.isError) && <InlineAlert variant="error">{problem ?? save.error?.message}</InlineAlert>}
          <div className="flex gap-2">
            <Btn size="sm" loading={save.isPending} disabled={!!problem || said(draft.calendar) === said(data.calendar)} onClick={() => save.mutate(draft.calendar)}>Send for approval</Btn>
            <Btn size="sm" variant="ghost" onClick={() => setDraft(null)}>Cancel</Btn>
          </div>
        </section>
      )}
      <section aria-label="What counts in them" className="rounded-xl border border-line bg-white px-5 py-4 text-[13.5px]">
        <h2 className="text-[14px] font-semibold text-ink">What follows your working hours</h2>
        <ul className="mt-1.5 list-disc pl-5 text-ink space-y-0.5">
          <li>The time allowed for each stage of a deal, and when it is late.</li>
          <li>The time a deal stops while the client has it.</li>
          <li>The time each credit approver has.</li>
          <li>The time a section has to answer a request, if you chose that in Sections.</li>
          <li>How long each department took, in its results.</li>
        </ul>
        <p className="mt-2 text-muted">The date by which you must answer a client who accepted is Ficium’s rule, the same for every bank. It skips weekends only.</p>
      </section>
    </div>
  )
}

const list = 'mt-2 grid sm:grid-cols-2 gap-x-6 text-[13.5px]', row = 'border-b border-ink/5 py-1.5'
const from = (country: string | null) => (country ? ` in ${country}` : '')

/** Public holidays to come. With onChange, each can be moved or worked. */
function Holidays({ c, state, onChange }: { c: Calendar; state: CalendarState; onChange?: (changes: Calendar['changes']) => void }) {
  const coming = comingHolidays(state)
  const open = state.holidays.filter((y) => !y.checked).map((y) => y.year)
  return (
    <div className="mt-4">
      <h3 className="text-[13.5px] font-semibold text-ink">Public holidays{from(state.country)}</h3>
      {!c.public ? <p className="text-[13.5px] text-muted">You work on public holidays.</p> : coming.length === 0 ? <p className="text-[13.5px] text-muted">The list for your country is not there yet. Ficium adds it.</p> : (
        <>
          <p className="text-[13px] text-muted">Updated by Ficium. Some dates follow the moon and may still move.{open.length > 0 && ` ${open.join(' and ')}: not yet checked against the official list.`}</p>
          <ul className={list}>
            {coming.map(([day, name]) => {
              const changed = day in c.changes, to = c.changes[day]
              const how = !changed ? 'off' : to === null ? 'work' : 'move'
              return (
                <li key={day} className={row}>
                  <span className={`font-medium wrap-break-word ${changed && !onChange ? 'text-muted line-through' : 'text-ink'}`}>{name}</span>
                  <span className="block text-muted">{dayOffWords(day)}</span>
                  {!onChange && changed && <span className="block text-amber-800">{to ? `Taken on ${dayOffWords(to)}` : 'You work that day'}</span>}
                  {onChange && (
                    <span className="mt-1 mb-1 flex flex-wrap gap-2">
                      <select className={small} aria-label={`${name}, ${dayOffWords(day)}`} value={how}
                              onChange={(e) => onChange(e.target.value === 'off' ? without(c.changes, day) : { ...c.changes, [day]: e.target.value === 'work' ? null : '' })}>
                        <option value="off">Day off</option><option value="move">On another day</option><option value="work">We work</option>
                      </select>
                      {how === 'move' && <input type="date" className={small} aria-label={`${name}: the other day`} value={to ?? ''} onChange={(e) => onChange({ ...c.changes, [day]: e.target.value })} />}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
}

/** The bank's own days off. */
function Own({ c, onRemove }: { c: Calendar; onRemove?: (key: string) => void }) {
  const own = daysOff(c)
  return (
    <div className="mt-4">
      <h3 className="text-[13.5px] font-semibold text-ink">Your own days off</h3>
      {own.length === 0 && <p className="text-[13.5px] text-muted">None.</p>}
      <ul className={list}>
        {own.map(([key, name]) => (
          <li key={key} className={`${row} flex items-center justify-between gap-2`}>
            <span className="min-w-0"><span className="font-medium text-ink wrap-break-word">{name}</span><span className="block text-muted">{dayOffWords(key)}</span></span>
            {onRemove && <button type="button" aria-label={`Remove ${name}, ${dayOffWords(key)}`} className="p-1.5 rounded-lg text-muted hover:bg-ink/6 hover:text-ink" onClick={() => onRemove(key)}><X size={15} aria-hidden /></button>}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Form({ c, state, onChange }: { c: Calendar; state: CalendarState; onChange: (c: Calendar) => void }) {
  const [day, setDay] = useState(''), [name, setName] = useState(''), [yearly, setYearly] = useState(false)
  const key = yearly ? day.slice(5) : day
  const add = () => { onChange({ ...c, closed: { ...c.closed, [key]: name.trim() } }); setDay(''); setName(''); setYearly(false) }
  return (
    <>
      <div className="space-y-3">
        <div role="group" aria-label="Working days" className="flex flex-wrap gap-1.5">
          {DAYS.map((x, i) => {
            const on = c.days.includes(i + 1)
            return <button key={x} type="button" aria-pressed={on} onClick={() => onChange({ ...c, days: on ? c.days.filter((y) => y !== i + 1) : [...c.days, i + 1].sort((a, b) => a - b) })}
                           className={`px-3 py-1.5 rounded-full text-[13.5px] border ${on ? 'bg-ficium text-white border-ficium' : 'bg-white text-ink border-line'}`}>{x}</button>
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[14px]">
          From <input type="time" className={small} aria-label="From" value={c.from} onChange={(e) => onChange({ ...c, from: e.target.value })} />
          <span className="flex items-center gap-2">to <input type="time" className={small} aria-label="To" value={c.to} onChange={(e) => onChange({ ...c, to: e.target.value })} /></span>
        </div>
      </div>
      <div>
        <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" className="w-4 h-4 accent-ficium" checked={c.public} onChange={(e) => onChange({ ...c, public: e.target.checked })} />Public holidays are days off</label>
        {c.public && <Holidays c={c} state={state} onChange={(changes) => onChange({ ...c, changes })} />}
      </div>
      <div>
        <Own c={c} onRemove={(k) => onChange({ ...c, closed: without(c.closed, k) })} />
        <div className="mt-3 flex flex-wrap items-center gap-2 text-[14px]">
          <input type="date" className={small} aria-label="Date" value={day} onChange={(e) => setDay(e.target.value)} />
          <input className={`${small} w-44`} aria-label="Name of the day off" placeholder="e.g. Staff day" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          <label className="flex items-center gap-1.5"><input type="checkbox" className="w-4 h-4 accent-ficium" aria-label="Every year" checked={yearly} onChange={(e) => setYearly(e.target.checked)} />Every year</label>
          <Btn size="sm" variant="secondary" disabled={!day || !name.trim()} onClick={add}>Add</Btn>
        </div>
      </div>
    </>
  )
}
