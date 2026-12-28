/** Departments that work on deals (ficium-portal-api /institution/departments, db/143): shapes, words, calls. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { portalApi } from '@/shared/lib/portalApi'

export type Give = 'head' | 'open' | 'turn' | 'least'
export interface Department { key: string; name: string; people: string[]; checkers: string[]; heads: string[]; give: Give }
export interface Policy { departments: Department[]; reassign: 'heads' | 'checkers'; see: 'all' | 'theirs' }
interface Person { id: string; name: string; email: string; team: string | null; works: boolean }
export interface SetUp {
  live: { version_no: number; policy: Policy; live_from: string; approved_by: string | null } | null
  pending: { action_id: string; reason: string | null; maker_name: string | null; created_at: string } | null
  people: Person[]; starter: Policy
  used_by: { key: string; workflow: string; stage: string; two_people: boolean }[]
  /** Work can be shared by itself: part of the Sections add-on. */
  sharing: boolean
}
export interface Version {
  version_no: number; is_live: boolean; live_from: string; none: boolean; asked_by: string | null; approved_by: string | null
  changes: { field: string; before: string | null; after: string | null }[] | null
}
interface Staff { id: string; name: string; away: boolean; until: string | null; waiting: number; late: number; head: boolean; checker: boolean }
interface Mine {
  on: boolean; me: { away: boolean; until: string | null } | null
  departments: { key: string; name: string; member: boolean; head: boolean; give: Give; people: Staff[] }[]
}
interface Score { started: number; done: number; open: number; late: number; sent_back: number; hours: number | string | null; client_hours: number | string | null }
interface Results { days: number; departments: (Score & { key: string; name: string; people: (Score & { name: string | null })[] })[] }

export const GIVE: Record<Give, string> = {
  head: 'The head gives it to someone', open: 'Whoever is free takes it', turn: 'Given in turn', least: 'Given to who has the fewest',
}
export const REASSIGN = { heads: 'The head of the department', checkers: 'The head, and its checkers' }
export const SEE = { all: 'Everyone who works on deals', theirs: 'Only departments the deal has reached, and who made the offer' }

const URL = '/institution/departments'
const KEY = ['departments'] as const

export const useDepartments = () => useQuery({ queryKey: [...KEY, 'set-up'], queryFn: () => portalApi.get<SetUp>(URL) })
export const useVersions = () => useQuery({ queryKey: [...KEY, 'history'], queryFn: () => portalApi.get<Version[]>(`${URL}/history`) })
export const useDepartmentResults = (days: number) =>
  useQuery({ queryKey: [...KEY, 'results', days], queryFn: () => portalApi.get<Results>(`${URL}/results?days=${days}`) })

/** My departments and who is away. `on` is false for a bank without departments. */
export function useMyDepartments(): Mine {
  const { data } = useQuery({ queryKey: [...KEY, 'mine'], queryFn: () => portalApi.get<Mine>(`${URL}/mine`), staleTime: 60_000, retry: false })
  return data ?? { on: false, me: null, departments: [] }
}

export function useSendDepartments(onSent: (pending: boolean) => void) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { policy: Policy | null; reason?: string | null }) => portalApi.put<{ pending: boolean }>(URL, body),
    onSuccess: async (r) => { await qc.invalidateQueries(); onSent(r.pending) },
  })
}

/** A key that never changes, even when the department is renamed: the steps of workflows point at it. */
export function newDepartment(all: Department[]): Department {
  const used = new Set(all.map((d) => d.key))
  let n = all.length + 1
  while (used.has(`department_${n}`)) n++
  return { key: `department_${n}`, name: '', people: [], checkers: [], heads: [], give: 'head' }
}

/** What to fix before it can be sent, or null. The server checks the rest and says so in words. */
export function problem(p: Policy, two: SetUp['used_by']): string | null {
  for (const d of p.departments) {
    if (!d.name.trim()) return 'Give every department a name.'
    if (!d.heads.length) return `${d.name}: add a head. They give out the work and hear when it is late.`
    const step = two.find((u) => u.key === d.key && u.two_people)
    if (step && new Set([...d.people, ...d.checkers, ...d.heads]).size < 2) return `${d.name} has one person, and “${step.stage}” needs two: one does it, another checks it.`
  }
  return null
}
