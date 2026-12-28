/** The steps of a deal in words: where each stands, who has it, how long is left (portal-api, db/143). */
import type { PipelineDetail, StageInstance, StepEvent } from '../types/pipeline'

/** The steps this deal goes through, without those its workflow leaves out. */
export const needed = (stages: StageInstance[]) => stages.filter((s) => !s.left_out)

/** Steps that run at the same time belong together. */
export function together(stages: StageInstance[]): StageInstance[][] {
  const out: StageInstance[][] = []
  for (const s of stages) {
    if (s.alongside && out.length) out[out.length - 1]!.push(s); else out.push([s])
  }
  return out.map((g) => needed(g)).filter((g) => g.length > 0)
}

export const isOpen = (s: { status: string }) => s.status === 'active' || s.status === 'awaiting_approval'

/** "3 days left", "5 h left", "2 days late" */
export function timeLeft(iso: string | null, now = Date.now()): { text: string; late: boolean; soon: boolean } | null {
  if (!iso) return null
  const min = Math.round((new Date(iso).getTime() - now) / 60_000)
  const h = Math.floor(Math.abs(min) / 60)
  const n = h >= 48 ? `${Math.floor(h / 24)} days` : h >= 1 ? `${h} h` : `${Math.abs(min)} min`
  return { text: min < 0 ? `${n} late` : `${n} left`, late: min < 0, soon: min >= 0 && h < 24 }
}

/** Who a step waits for, as the reader should see it. Null: nobody in particular. */
export function withWhom(s: StageInstance): string | null {
  const w = s.work
  if (s.status === 'awaiting_approval') return s.approval_route ? 'Credit approvers' : w.department ? `A checker in ${w.department}` : 'A second person'
  return w.mine ? 'You' : w.owner ?? (w.department ? 'Nobody yet' : null)
}

export type Tone = 'done' | 'open' | 'checking' | 'late' | 'stopped' | 'ahead'
export function toneOf(s: StageInstance): Tone {
  if (s.status === 'completed') return 'done'
  if (s.status === 'blocked') return 'stopped'
  if (!isOpen(s)) return 'ahead'
  if (timeLeft(s.sla_due_at)?.late) return 'late'
  return s.status === 'awaiting_approval' ? 'checking' : 'open'
}

const WHAT: Record<StepEvent['what'], (e: StepEvent) => string> = {
  started: () => 'Started', given: (e) => `Given to ${e.owner ?? 'a colleague who has left'}`, taken: (e) => `${e.by ?? 'A colleague'} took it`,
  put_back: () => 'Put back', submitted: (e) => `${e.by ?? 'Your own system'} sent it to be checked`, refused: () => 'Sent back to be corrected',
  done: (e) => (e.by ? `Finished by ${e.by}` : 'Finished'), sent_back: () => 'Sent the deal back', reopened: () => 'Opened again', skipped: () => 'Left out: this deal doesn’t need it',
  late: () => 'Late: its owner and the head were told',
}
/** "Given to Ravi, by Anna: knows the client" */
export const eventWords = (e: StepEvent) =>
  `${WHAT[e.what](e)}${e.by && !['taken', 'submitted', 'done'].includes(e.what) ? `, by ${e.by}` : ''}${e.reason ? `: ${e.reason}` : ''}`

/** The finished steps an open one can be sent back to, nearest first. */
export function canGoBackTo(deal: PipelineDetail, from: StageInstance): StageInstance[] {
  const groups = together(deal.stages)
  const at = groups.findIndex((g) => g.some((s) => s.id === from.id))
  return groups.slice(0, at).flat().filter((s) => s.status === 'completed').reverse()
}
/** The finished steps done again when the deal goes back to `to`: credit and what follows it always, or everything after. */
export function doneAgain(deal: PipelineDetail, to: StageInstance, everything: boolean): StageInstance[] {
  const groups = together(deal.stages)
  const at = groups.findIndex((g) => g.some((s) => s.id === to.id))
  const credit = groups.findIndex((g, i) => i >= at && g.some((s) => s.approval_route && s.status === 'completed'))
  const from = everything ? at + 1 : credit
  return from < 0 ? [] : groups.slice(from).flat().filter((s) => s.status === 'completed' && s.id !== to.id)
}
