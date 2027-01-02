/**
 * Deal workflows (portal-api /pipelines/templates, db/126): what a deal goes through after a client
 * accepts. A workflow is read whole, edited as a draft in the browser and sent back whole, as one
 * request that a second administrator approves.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { portalApi } from '@/shared/lib/portalApi'
import { conditionWords, type Condition, type Field } from '@/institution/client-tiers/lib/tiers'
import type { DocumentType, ProvidedBy } from '@/institution/checklist/types'
import type { DecisionSource, StageKey } from '@/institution/pipeline/types/pipeline'

export interface WorkflowDocument {
  id: string | null            // null: not saved yet
  name: string
  description: string | null
  provided_by: ProvidedBy
  mandatory: boolean
  document_type: DocumentType | null
  max_age_days: number | null
}

export interface WorkflowStage {
  id: string | null
  stage_key: StageKey
  label: string
  description: string | null
  sla_hours: number
  requires_maker_checker: boolean
  approval_route: boolean
  decision_source: DecisionSource
  borrower_label: string | null
  borrower_visible: boolean
  /** The key of the department that does it, or OFFERER. Null: anyone who works on deals. */
  department: string | null
  /** Another department does it when its rule fits. The first that fits wins. */
  department_rules: DepartmentRule[] | null
  /** Starts together with the stage before it. */
  alongside: boolean
  /** The deal needs it only if all of this is true. Null: always. */
  only_when: Condition[] | null
  documents: WorkflowDocument[]
}

export interface Workflow {
  name: string
  description: string | null
  is_active: boolean
  stages: WorkflowStage[]
  documents: WorkflowDocument[]     // needed for the deal, at no one stage
}

export interface SavedWorkflow extends Workflow {
  id: string
  version: string
  product_code: string | null
  product_label: string | null
  is_default: boolean
}

export interface WorkflowRow {
  id: string
  name: string
  product_code: string | null       // null: covers every product without its own
  product_label: string | null
  is_default: boolean
  is_active: boolean
  stage_count: number
  waiting_id: string | null         // a change waiting for a second administrator
  asked_by: string | null
  asked_by_me: boolean | null
  last_changed_at: string | null
  last_changed_by: string | null
  last_approved_by: string | null
}

export interface WorkflowList {
  workflows: WorkflowRow[]
  waiting_new: { waiting_id: string; name: string; asked_by: string | null; asked_by_me: boolean }[]
}

const URL = '/pipelines/templates'
const QK = ['workflows'] as const

export const useWorkflows = () => useQuery({ queryKey: QK, queryFn: () => portalApi.get<WorkflowList>(URL) })

export const useWorkflow = (id: string, enabled: boolean) =>
  useQuery({ queryKey: [...QK, id], queryFn: () => portalApi.get<SavedWorkflow>(`${URL}/${id}`), enabled })

interface DepartmentRule { department: string; when: Condition[] }
/** Instead of a department: the one that made the offer on this deal. */
export const OFFERER = '@offer'

export interface Choices {
  /** offers: its people take requests. deals: they work on deals. */
  departments: { key: string; name: string; offers: boolean; deals: boolean }[]
  /** The bank has the add-on that gives stages to departments. */
  gives_steps: boolean
  fields: Field[]
}
const NONE: Choices = { departments: [], gives_steps: false, fields: [] }
/** What a stage can be given: the bank's departments, and what it can depend on. */
export const useChoices = (): Choices => useQuery({ queryKey: [...QK, 'choices'], queryFn: () => portalApi.get<Choices>(`${URL}/choices`), staleTime: 60_000 }).data ?? NONE
export const departmentName = (key: string, c: Choices) => (key === OFFERER ? 'The department that made the offer' : c.departments.find((d) => d.key === key)?.name ?? 'A department that no longer exists')
/** "Amount: at least MUR 5,000,000; Who made the offer: Private banking" */
export const onlyWhenWords = (when: Condition[], c: Choices) => when.map((x) => {
  const names = c.fields.find((f) => f.field === x.field)?.names
  return conditionWords(names && Array.isArray(x.value) ? { ...x, value: x.value.map((k) => names[String(k)] ?? 'a department that no longer exists') } : x)
}).join('; ')

/** Send a whole workflow: a changed one with the version it was read at, or a new one with its product. */
export function useSendWorkflow() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (to: { id: string; version: string; body: Workflow } | { product_code: string | null; body: Workflow }) =>
      'id' in to
        ? portalApi.put<{ pending: boolean }>(`${URL}/${to.id}`, { ...to.body, version: to.version })
        : portalApi.post<{ pending: boolean }>(URL, { ...to.body, product_code: to.product_code }),
    onSuccess: () => qc.invalidateQueries({ queryKey: QK }),
  })
}

/** Just what is edited and sent, without what the server adds around it. */
export const editable = ({ name, description, is_active, stages, documents }: Workflow): Workflow =>
  ({ name, description, is_active, stages, documents })

export const coverage = (w: { product_code: string | null; product_label: string | null }) =>
  w.product_code ? (w.product_label ?? w.product_code) : 'Every product without its own workflow'

/** The list with one item moved up (-1) or down (+1). */
export function moved<T>(list: T[], from: number, by: -1 | 1): T[] {
  const out = [...list]
  out.splice(from + by, 0, ...out.splice(from, 1))
  return out
}
