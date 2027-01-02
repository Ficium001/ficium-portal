/** Deals for tests: a step without a department that nobody has, and steps by name. */
import type { PipelineDetail, StageInstance, StepWork } from '../types/pipeline'

export const WORK: StepWork = {
  department_key: null, department: null, owner_id: null, owner: null, mine: false, can_take: false, can_give: false, can_put_back: false, can_move: false,
  can_do: false, checker: false, worked: false, can_send_back: false,
}
export const step = (label: string, over: Omit<Partial<StageInstance>, 'work'> & { work?: Partial<StepWork> } = {}): StageInstance => ({
  id: label, pipeline_id: 'd1', position: 1, status: 'pending', stage_key: 'custom', label, description: '', borrower_label: '', borrower_visible: true, requires_maker_checker: false,
  requires_documents: false, approval_route: false, decision_source: 'internal', documents_required: 0, documents_done: 0, approval_instance_id: null, approval_status: null, rejection_reason: null,
  sla_hours: 48, sla_due_at: null, sla_breached: false, notes: null, documents: [], submitted_by: null, submitted_at: null, approved_by: null, approved_at: null, started_at: null,
  completed_at: null, updated_at: '', alongside: false, left_out: null, department: null, waiting: null, ...over, work: { ...WORK, ...over.work },
})
export const deal = (...stages: StageInstance[]) => ({ id: 'd1', status: 'active', stages, history: [], credit_decisions: [] }) as unknown as PipelineDetail
export const DEAL = deal()
