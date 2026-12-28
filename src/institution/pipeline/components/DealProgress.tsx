/**
 * DealProgress — the bank's own steps for this deal, from start to end: what is done, who has it now, how long is left.
 * The steps come from the product's workflow (Setup › Deal workflows). Steps that run at the same time share a column.
 * On a phone: a thin bar, the step it is at, and the rest on request.
 */
import { useState } from 'react'
import { AlertTriangle, Check, Clock, User, X } from 'lucide-react'
import { locale } from '@/shared/lib/market'
import type { PipelineDetail, StageInstance } from '@/institution/pipeline/types/pipeline'
import { isOpen, needed, timeLeft, together, toneOf, waitingWords, withWhom, type Tone } from '../lib/steps'

const BAR: Record<Tone, string> = { client: 'bg-sky-500', done: 'bg-ficium', open: 'bg-ficium/45', checking: 'bg-amber-500', late: 'bg-red-600', stopped: 'bg-red-600', ahead: 'bg-ink/12' }
const DOT: Record<Tone, string> = {
  client: 'bg-sky-600 text-white', done: 'bg-ficium text-white', open: 'bg-white text-ficium border-2 border-ficium', checking: 'bg-amber-500 text-white',
  late: 'bg-red-600 text-white', stopped: 'bg-red-600 text-white', ahead: 'bg-white text-muted border border-ink/25',
}
const day = (s: string) => new Date(s).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })

/** Under the name: where it stands. */
function words(s: StageInstance): string {
  if (s.status === 'completed') return s.completed_at ? `Done ${day(s.completed_at)}` : 'Done'
  if (s.status === 'blocked') return 'Declined'
  if (s.status === 'skipped') return 'Not done'
  if (!isOpen(s)) return s.department ?? 'Not started'
  const left = timeLeft(s.sla_due_at)
  if (s.waiting) return [waitingWords(s.waiting), left?.late && left.text].filter(Boolean).join(', ')
  return [withWhom(s), left?.text].filter(Boolean).join(', ') || 'Under way'
}

function Step({ s, n }: { s: StageInstance; n: number }) {
  const tone = toneOf(s)
  return (
    <div className="flex items-start gap-2 min-w-0" aria-current={isOpen(s) ? 'step' : undefined}>
      <span aria-hidden className={`mt-px w-5.5 h-5.5 rounded-full grid place-items-center text-[12px] font-bold shrink-0 ${DOT[tone]}`}>
        {tone === 'done' ? <Check size={13} strokeWidth={3} /> : tone === 'stopped' ? <X size={13} strokeWidth={3} /> : tone === 'late' ? <AlertTriangle size={12} /> : tone === 'checking' ? <Clock size={12} /> : tone === 'client' ? <User size={12} /> : n}
      </span>
      <span className="min-w-0">
        <span className={`block text-[13.5px] leading-snug wrap-break-word ${tone === 'ahead' ? 'text-muted' : 'text-ink'} ${isOpen(s) ? 'font-bold' : 'font-medium'}`}>{s.label}</span>
        <span className={`block text-[13px] leading-snug ${tone === 'late' ? 'text-red-700 font-semibold' : tone === 'checking' ? 'text-amber-800' : tone === 'client' ? 'text-sky-800 font-semibold' : 'text-muted'}`}>
          {s.status === 'active' && s.department && <span className="block text-ink/70 font-normal">{s.department}{s.waiting && s.work.owner && `, ${s.work.mine ? 'you' : s.work.owner}`}</span>}{words(s)}
        </span>
      </span>
    </div>
  )
}

export function DealProgress({ deal }: { deal: PipelineDetail }) {
  const [all, setAll] = useState(false)
  const steps = needed(deal.stages), groups = together(deal.stages)
  if (steps.length === 0) return null
  const at = steps.findIndex(isOpen)
  const open = steps.filter(isOpen)
  const number = new Map(steps.map((s, i) => [s.id, i + 1]))
  const worst = (g: StageInstance[]): Tone => (['stopped', 'late', 'client', 'checking', 'open', 'ahead', 'done'] as const).find((t) => g.some((s) => toneOf(s) === t)) ?? 'ahead'
  const said = at >= 0 ? `Step ${at + 1} of ${steps.length}` : deal.status === 'completed' ? `All ${steps.length} steps done` : `${steps.filter((s) => s.status === 'completed').length} of ${steps.length} steps done`

  return (
    <section aria-label="Progress" className="bg-white border border-line rounded-card shadow-card px-4 py-3.5">
      <p className="text-[13.5px] font-semibold text-ink">{said}{open.length > 1 && <span className="font-normal text-muted">, {open.length} at the same time</span>}</p>
      {/* Phone */}
      <div className="sm:hidden">
        <div className="mt-2.5 flex gap-1" aria-hidden>{groups.map((g) => <span key={g[0]!.id} className={`h-2 flex-1 rounded-full ${BAR[worst(g)]}`} />)}</div>
        <ol className="mt-3 space-y-3">{(all ? steps : open).map((s) => <li key={s.id}><Step s={s} n={number.get(s.id)!} /></li>)}</ol>
        {steps.length > open.length && <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="mt-3 min-h-8 text-[13.5px] font-semibold text-ficium">{all ? 'Show less' : 'Show every step'}</button>}
      </div>
      {/* Wider: a column each, as many rows as they need */}
      <ol className="mt-3 hidden sm:grid gap-x-3 gap-y-4 grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
        {groups.map((g) => (
          <li key={g[0]!.id} className="min-w-0">
            <span aria-hidden className={`block h-1.5 rounded-full mb-2.5 ${BAR[worst(g)]}`} />
            <div className="space-y-3">{g.map((s) => <Step key={s.id} s={s} n={number.get(s.id)!} />)}</div>
          </li>
        ))}
      </ol>
    </section>
  )
}
