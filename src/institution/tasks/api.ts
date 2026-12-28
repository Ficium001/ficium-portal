/**
 * Tasks: ask a colleague, by name, to do something on a deal (portal-api app/api/deal_tasks.py).
 * Keys sit under the deal's own, so whatever refreshes the deal refreshes its tasks.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PK } from '@/institution/pipeline/hooks/usePipeline'
import { portalApi } from '@/shared/lib/portalApi'

export interface DealTask {
  id: string
  pipeline_id: string
  stage_id: string | null
  document_id: string | null
  what: string
  /** A day, YYYY-MM-DD. */
  due_on: string | null
  late: boolean
  /** closed: by itself, because its stage, document or deal was settled. */
  status: 'open' | 'done' | 'cancelled' | 'closed'
  answer: string | null
  /** Goes back and forth until who asked says it is answered. turn: whose move. */
  question: boolean
  turn: 'asked' | 'asker' | null
  messages: { by: string; body: string; at: string }[]
  about: 'deal' | 'stage' | 'document' | 'condition'
  about_label: string | null
  assignee_name: string
  /** False once they left, or lost access to deals: pass it on. */
  assignee_can_act: boolean
  asked_by_name: string
  consumer_ref: string
  product_label: string | null
  borrower_name: string | null
  is_mine: boolean
  asked_by_me: boolean
  can_finish: boolean
  can_reply: boolean
  waits_for_me: boolean
  can_cancel: boolean
  can_pass: boolean
}

export interface Person { id: string; name: string; team: string | null; is_me: boolean }

export interface NewTask { what: string; people: string[]; due_on?: string; stage_id?: string; document_id?: string; question?: boolean }

const TASKS = ['tasks'] as const

export const usePeople = () => useQuery({
  queryKey: [...TASKS, 'people'], queryFn: () => portalApi.get<Person[]>('/tasks/people'), staleTime: 60_000,
})

export const useDealTasks = (pipelineId: string) => useQuery({
  queryKey: [...PK.detail(pipelineId), 'tasks'], queryFn: () => portalApi.get<DealTask[]>(`/pipelines/${pipelineId}/tasks`), staleTime: 20_000,
})

export const useTasks = (view: 'mine' | 'asked', state: 'open' | 'closed', enabled = true) => useQuery({
  queryKey: [...TASKS, view, state], queryFn: () => portalApi.get<DealTask[]>(`/tasks?view=${view}&state=${state}`), enabled, staleTime: 20_000,
})

/** Every change to a task shows on the deal, in the lists and in where the deal stands. */
function useChange<T>(send: (v: T) => Promise<unknown>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: send,
    onSuccess: () => { for (const queryKey of [TASKS, PK.all]) void qc.invalidateQueries({ queryKey }) },
  })
}

export const useAsk = (pipelineId: string) => useChange((t: NewTask) => portalApi.post(`/pipelines/${pipelineId}/tasks`, t))
export const useFinishTask = () => useChange((t: { id: string; answer?: string }) => portalApi.post(`/tasks/${t.id}/done`, { answer: t.answer }))
export const useReply = () => useChange((t: { id: string; body: string }) => portalApi.post(`/tasks/${t.id}/reply`, { body: t.body }))
export const useCancelTask = () => useChange((id: string) => portalApi.post(`/tasks/${id}/cancel`, {}))
export const usePassTask = () => useChange((t: { id: string; to: string }) => portalApi.post(`/tasks/${t.id}/pass`, { to: t.to }))
