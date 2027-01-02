/** Whose income and debts the bank's rules read when several people ask together. GET / PUT /institution/joint-requests. */
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Btn, InlineAlert } from '@/institution/components/primitives'
import { portalApi } from '@/shared/lib/portalApi'

type Figures = 'together' | 'first'
interface State { figures: Figures; pending: Figures | null; can_change: boolean }
const KEY = ['joint-requests'] as const, URL = '/institution/joint-requests'
const WORDS: Record<Figures, [title: string, about: string]> = {
  together: ['Everyone together', 'Income, repayments and net worth are added up. A guarantor is left out.'],
  first: ['The first person only', 'The others are shown, and count for nothing in a rule.'],
}

export function JointFigures() {
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: KEY, queryFn: () => portalApi.get<State>(URL) })
  const [draft, setDraft] = useState<Figures | null>(null)
  const save = useMutation({
    mutationFn: (figures: Figures) => portalApi.put<State>(URL, { figures }),
    // Tiers and the figures behind them may read differently now.
    onSuccess: async () => { setDraft(null); await qc.invalidateQueries() },
  })
  if (!data?.figures) return null
  return (
    <section aria-label="Joint requests" className="mt-5 rounded-2xl border border-border bg-white px-4 py-4 text-[13.5px]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[14px] font-semibold text-ink">When two people ask together</h2>
          <p className="text-muted">Whose figures your tiers, new request rules, automatic offers and deal steps read. To treat joint requests apart, use the condition &ldquo;Two people ask together&rdquo; in a rule.</p>
        </div>
        {data.can_change && !draft && !data.pending && <Btn size="sm" variant="secondary" onClick={() => { save.reset(); setDraft(data.figures) }}>Change</Btn>}
      </div>
      {!draft && <p className="mt-2 text-ink"><span className="font-semibold">{WORDS[data.figures][0]}.</span> {WORDS[data.figures][1]}</p>}
      {data.pending && <div className="mt-3"><InlineAlert variant="warning">Waiting for a second person to approve: {WORDS[data.pending][0].toLowerCase()}.</InlineAlert></div>}
      {draft && (
        <fieldset className="mt-3 space-y-3">
          <legend className="sr-only">Whose figures count</legend>
          {(Object.keys(WORDS) as Figures[]).map((k) => (
            <label key={k} className="flex items-start gap-2 text-ink">
              <input type="radio" name="joint-figures" className="w-4 h-4 mt-0.5 accent-ficium" checked={draft === k} onChange={() => setDraft(k)} />
              <span><span className="font-semibold">{WORDS[k][0]}.</span> {WORDS[k][1]}</span>
            </label>
          ))}
          {save.isError && <InlineAlert variant="error">{save.error.message}</InlineAlert>}
          <div className="flex gap-2">
            <Btn size="sm" loading={save.isPending} disabled={draft === data.figures} onClick={() => save.mutate(draft)}>Send for approval</Btn>
            <Btn size="sm" variant="ghost" onClick={() => setDraft(null)}>Cancel</Btn>
          </div>
        </fieldset>
      )}
    </section>
  )
}
