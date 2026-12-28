/** What happens while a deal waits for the client: the deadline, who is told, and reminders. GET / PUT /institution/client-wait. */
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Btn, FormField, InlineAlert, inputCls } from '@/institution/components/primitives'
import { portalApi } from '@/shared/lib/portalApi'
import { getTokenPayload } from '@/shared/lib/ficiumAuth'

interface Wait { pause: boolean; tell_days: number | null; remind_days: number | null; remind_times: number }
interface State { now: Wait; pending: Wait | null }
const KEY = ['client-wait'] as const, URL = '/institution/client-wait'
const DAYS = [1, 2, 3, 4, 5, 7, 10, 14, 21, 30]
const days = (n: number) => (n === 1 ? '1 day' : `${n} days`)

const words = (w: Wait) => [
  w.pause ? 'The deadline of the step stops.' : 'The deadline of the step goes on.',
  w.tell_days ? `Whoever has the step is told after ${days(w.tell_days)}.` : 'Nobody is told that the client is slow.',
  w.remind_days ? `The client is reminded by itself every ${w.remind_days === 1 ? 'day' : days(w.remind_days)}, at most ${w.remind_times === 1 ? 'once' : `${w.remind_times} times`}.` : 'The client is reminded only when someone at the bank does it.',
]

export function ClientWait() {
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: KEY, queryFn: () => portalApi.get<State>(URL) })
  const [draft, setDraft] = useState<Wait | null>(null)
  const save = useMutation({ mutationFn: (w: Wait) => portalApi.put<State>(URL, w), onSuccess: (s) => { qc.setQueryData(KEY, s); setDraft(null) } })
  if (!data?.now) return null
  const isAdmin = getTokenPayload()?.user_role === 'institution_admin'
  const choose = (label: string, value: number | null, none: string, set: (n: number | null) => void, say: (n: number) => string) => (
    <FormField label={label}>
      <select className={inputCls} aria-label={label} value={value ?? ''} onChange={(e) => set(e.target.value ? Number(e.target.value) : null)}>
        <option value="">{none}</option>{[...new Set([...DAYS, ...(value ? [value] : [])])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{say(n)}</option>)}
      </select>
    </FormField>
  )
  return (
    <section aria-label="Waiting for the client" className="mb-5 rounded-2xl border border-border bg-white px-4 py-4 text-[13.5px]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[14px] font-semibold text-ink">While a deal waits for the client</h2>
          <p className="text-muted">For every workflow. A stage waits for the client when only their papers are missing.</p>
        </div>
        {isAdmin && !draft && !data.pending && <Btn size="sm" variant="secondary" onClick={() => { save.reset(); setDraft(data.now) }}>Change</Btn>}
      </div>
      {!draft && <ul className="mt-2 list-disc pl-5 text-ink space-y-0.5">{words(data.now).map((w) => <li key={w}>{w}</li>)}</ul>}
      {data.pending && <div className="mt-3"><InlineAlert variant="warning">Waiting for a second person to approve: {words(data.pending).join(' ')}</InlineAlert></div>}
      {draft && (
        <div className="mt-3 space-y-3">
          <label className="flex items-center gap-2 text-ink"><input type="checkbox" className="w-4 h-4 accent-ficium" checked={draft.pause} onChange={(e) => setDraft({ ...draft, pause: e.target.checked })} />Stop the deadline of the step meanwhile</label>
          <div className="grid sm:grid-cols-3 gap-3">
            {choose('Tell whoever has the step', draft.tell_days, 'Never', (tell_days) => setDraft({ ...draft, tell_days }), (n) => `After ${days(n)}`)}
            {choose('Remind the client by itself', draft.remind_days, 'No, only by hand', (remind_days) => setDraft({ ...draft, remind_days }), (n) => (n === 1 ? 'Every day' : `Every ${days(n)}`))}
            {draft.remind_days && (
              <FormField label="At most"><select className={inputCls} aria-label="At most" value={draft.remind_times} onChange={(e) => setDraft({ ...draft, remind_times: Number(e.target.value) })}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n === 1 ? 'Once' : `${n} times`}</option>)}</select></FormField>
            )}
          </div>
          <p className="text-[13px] text-muted">A reminder is a message from your bank in the client&apos;s app, between 8:00 and 18:00, naming the papers. They get a notice and an email.</p>
          {save.isError && <InlineAlert variant="error">{save.error.message}</InlineAlert>}
          <div className="flex gap-2">
            <Btn size="sm" loading={save.isPending} disabled={JSON.stringify(draft) === JSON.stringify(data.now)} onClick={() => save.mutate(draft)}>Send for approval</Btn>
            <Btn size="sm" variant="ghost" onClick={() => setDraft(null)}>Cancel</Btn>
          </div>
        </div>
      )}
    </section>
  )
}
