/** Departments (ficium-portal-api /institution/departments, /members, /institution/work): shapes, words and calls. One list
    says who is in the bank, what they open, what work they get, and what they sign off. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { condDraft, condFrom, type Condition, type DraftCond, type Field, type Seen } from '@/institution/client-tiers/lib/tiers'
import { poll60s } from '@/shared/lib/polling'
import { portalApi } from '@/shared/lib/portalApi'
import type { Role } from '@/shared/hooks/useMyAccess'
import { MODULE_BY_KEY } from '@/shared/lib/modules'

export type { Role }
export type Give = 'open' | 'turn' | 'least' | 'head'
export interface Department {
  /** Never changes, even when the name does: rules and workflows point at it. */
  key: string; name: string; about: string
  opens: string[]
  /** null: every product of the bank. */
  products: string[] | null
  people: { id: string; role: Role }[]
  give: Give; see: 'bank' | 'department' | 'own'; offer: 'anyone' | 'owner'; tell: 'owner' | 'everyone' | 'heads'; auto: boolean
  late: { hours: number; then: { hours: number; to: string } | null } | null
}
/** What waits there now, and what names it. */
export interface Listed extends Department {
  requests: number; steps: number; used_by: { kind: 'step' | 'requests' | 'credit'; what: string }[]
}
export interface Pending { action_id: string; reason: string | null; maker_name: string | null; created_at: string }
export interface SetUp {
  departments: Listed[]; products: { id: string; label: string }[]
  /** The add-on that shares out work. */
  shares_work: boolean
  /** New requests go to departments by rules. */
  sends_requests: boolean
  /** What nobody can do as things are, in sentences. */
  problems: string[]
  /** Keys of departments that were removed. */
  gone: string[]
  pending: Pending | null
}
export interface Change { save: Department[]; remove: { key: string; to: string | null }[]; reason?: string }
export interface Checked { problem: string | null; effect: { name: string; said: string }[] }
export interface Past {
  id: string; category: string; label: string | null; at: string; asked_by: string | null; approved_by: string | null
  changes: { field: string; before: string | null; after: string | null }[] | null
}

/** Somebody of the bank, with their departments. */
export interface Person {
  id: string; auth_user_id: string | null; full_name: string | null; email: string; active: boolean; is_admin: boolean; is_primary_admin: boolean; away: boolean
  created_at: string; departments: { key: string; name: string; role: Role }[]
}
export interface InDepartment { key: string; role: Role }
export interface Cases {
  requests: number; deals: number; tasks: number; can_hand_over: boolean
  colleagues: { id: string; name: string; away: boolean; departments: string }[]
}
export interface HandedOver { cases: number; tasks: number; left: { why: string; count: number }[] }

// ── words ───────────────────────────────────────────────────────────────────

export const ROLE: Record<Role, string> = { works: 'Does the work', checks: 'Checker', head: 'Head', looks: 'Only looks' }
export const ROLE_ABOUT: Record<Role, string> = {
  works: 'Makes offers and does the steps of deals.',
  checks: 'Also approves what colleagues did, never their own work, and gives out the work.',
  head: 'Does all a checker does, and hears when something is late.',
  looks: 'Reads everything, changes nothing.',
}
export const ROLES = Object.keys(ROLE) as Role[]
export const GIVE: Record<Give, string> = {
  open: 'Whoever is free takes it', turn: 'Given in turn', least: 'Given to who has the fewest', head: 'The head gives it out',
}
export const SEE = { bank: 'Everyone who opens requests or deals', department: 'Only its own people', own: 'Each their own, and what nobody has yet' }
export const OFFER = { anyone: 'Anyone in the department', owner: 'Only the person who has the request, a checker or the head' }
export const TELL = { owner: 'The person who gets it', everyone: 'Everyone in the department', heads: 'Its heads' }

export const nameOf = (p: Pick<Person, 'full_name' | 'email'>) => p.full_name?.trim() || p.email
/** "Retail (checker)" */
export const inWords = (d: { name: string; role: Role }) => (d.role === 'works' ? d.name : `${d.name} (${ROLE[d.role].toLowerCase()})`)
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** What a department can open, as the menu groups it. Approving offers is no page to tick: it comes with checking in a
    department that makes them. */
export const PAGES: readonly (readonly [string, readonly string[]])[] = [
  ['Requests and offers', ['inst:marketplace', 'inst:bids', 'inst:autobid']],
  ['Deals', ['inst:pipeline', 'inst:approvals', 'inst:esign', 'inst:booking']],
  ['Every day', ['inst:dashboard', 'inst:notifications', 'inst:analytics']],
  ['Setting up the bank', ['inst:products', 'inst:benefits', 'inst:doctemplates', 'inst:settings', 'inst:team', 'inst:dual_control', 'inst:audit']],
]
export const pageName = (key: string) => MODULE_BY_KEY[key]?.label ?? key.replace('inst:', '').replace(/_/g, ' ')
const makesOffers = (d: Pick<Department, 'opens'>) => d.opens.some((o) => o === 'inst:marketplace' || o === 'inst:bids')
const opensFor = (d: Pick<Department, 'opens'>, role: Role): string[] => ((role === 'checks' || role === 'head') && makesOffers(d) ? [...d.opens, 'inst:bid_approval'] : d.opens)
/** "Requests and messages, Bids, Approve offers", in the order of the menu. */
export function opensWords(all: Pick<Department, 'key' | 'opens'>[], inThem: InDepartment[]): string {
  const open = new Set(inThem.flatMap((x) => { const d = all.find((y) => y.key === x.key); return d ? opensFor(d, x.role) : [] }))
  const order = PAGES.flatMap(([, keys]) => keys.flatMap((k) => (k === 'inst:bids' ? [k, 'inst:bid_approval'] : [k])))
  return order.filter((k) => open.has(k)).map(pageName).join(', ')
}

/** The usual ones, to start from. */
export const USUAL: readonly Pick<Department, 'name' | 'about' | 'opens'>[] = [
  { name: 'Retail banking', about: 'Loans, cards and deposits for people.', opens: ['inst:marketplace', 'inst:bids', 'inst:pipeline'] },
  { name: 'Corporate banking', about: 'Loans and deposits for companies.', opens: ['inst:marketplace', 'inst:bids', 'inst:pipeline'] },
  { name: 'Private banking', about: 'Clients with the most wealth.', opens: ['inst:marketplace', 'inst:bids', 'inst:pipeline'] },
  { name: 'Credit risk', about: 'Decides on credit.', opens: ['inst:pipeline', 'inst:approvals'] },
  { name: 'Legal', about: 'Contracts, security and signatures.', opens: ['inst:pipeline', 'inst:esign', 'inst:doctemplates'] },
  { name: 'Operations', about: 'Pays out and books the deal.', opens: ['inst:pipeline', 'inst:booking'] },
].map((d) => ({ ...d, opens: ['inst:dashboard', 'inst:notifications', ...d.opens] }))

export const EMPTY: Department = {
  key: '', name: '', about: '', opens: ['inst:dashboard', 'inst:notifications'], products: null, people: [], give: 'open', see: 'bank', offer: 'anyone', tell: 'owner', auto: true, late: null,
}
/** "Private banking" gives private_banking. The bank's own systems read it, and no key is ever used twice. */
export function keyFor(name: string, taken: string[]): string {
  const base = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 36) || 'department'
  let key = base
  for (let n = 2; taken.includes(key); n++) key = `${base}_${n}`
  return key
}
/** What is sent: the department itself, without what the list adds to it. */
export const asSent = ({ key, name, about, opens, products, people, give, see, offer, tell, auto, late }: Department): Department =>
  ({ key, name: name.trim(), about: about.trim(), opens, products, people, give, see, offer, tell, auto, late })

// ── changes not sent yet ────────────────────────────────────────────────────

/** now: as it will be. was: as it was when editing began, or null for a new one. */
export interface Drafts { save: Record<string, { now: Department; was: Department | null }>; remove: Record<string, string | null> }
export const NO_DRAFTS: Drafts = { save: {}, remove: {} }
const DRAFTS = ['departments-drafts'] as const

/** Kept while the person looks at other pages, and gone with everything else when they sign out. */
export function useDrafts(): [Drafts, (next: Drafts) => void] {
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: DRAFTS, enabled: false, queryFn: (): Drafts => NO_DRAFTS, initialData: NO_DRAFTS, staleTime: Infinity, gcTime: Infinity })
  return [data, (next) => qc.setQueryData(DRAFTS, next)]
}
const shape = (d: Department) => JSON.stringify({ ...asSent(d), opens: [...d.opens].sort(), products: d.products && [...d.products].sort(), people: d.people.map((p) => `${p.id} ${p.role}`).sort() })
const same = (a: Department, b: Department) => shape(a) === shape(b)
/** The draft with one department changed. One that is back to what it was is no change. */
export function keep(all: Drafts, now: Department, live: Department | null): Drafts {
  const { [now.key]: mine, ...others } = all.save
  return { ...all, save: live && same(now, live) ? others : { ...all.save, [now.key]: { now, was: mine?.was ?? (live && asSent(live)) } } }
}
/** The list as it will be: what is there now, with the drafts over it, and the new ones. */
export function withDrafts(live: Listed[], all: Drafts): (Listed & { draft: 'new' | 'changed' | 'removed' | null })[] {
  const old = live.map((d) => ({ ...d, ...all.save[d.key]?.now, draft: d.key in all.remove ? 'removed' as const : all.save[d.key] ? 'changed' as const : null }))
  const added = Object.values(all.save).filter((x) => !live.some((d) => d.key === x.now.key)).map((x) => ({ ...x.now, requests: 0, steps: 0, used_by: [], draft: 'new' as const }))
  return [...old, ...added]
}
export const asChange = (all: Drafts): Change => ({
  save: Object.values(all.save).filter((x) => !(x.now.key in all.remove)).map((x) => asSent(x.now)), remove: Object.entries(all.remove).map(([key, to]) => ({ key, to })),
})
/** Changed by someone else since I began. */
export const overtaken = (live: Listed[], all: Drafts): string[] =>
  Object.values(all.save).flatMap(({ now, was }) => { const d = live.find((x) => x.key === now.key); return was && d && !same(was, d) ? [d.name] : [] })

// ── calls ───────────────────────────────────────────────────────────────────

const URL = '/institution/departments', WORK = '/institution/work'
const KEY = ['departments'] as const

export const useDepartments = (enabled = true) => useQuery({ queryKey: [...KEY, 'set-up'], enabled, queryFn: () => portalApi.get<SetUp>(URL) })
export const usePast = () => useQuery({ queryKey: [...KEY, 'history'], queryFn: () => portalApi.get<Past[]>(`${URL}/history`) })
const everyone = (enabled: boolean) => ({
  queryKey: ['institution', 'members'], enabled, staleTime: 30_000, queryFn: () => portalApi.get<Person[]>('/members?include_inactive=true'),
})
/** Everyone in the bank, also those whose access is switched off. */
export const usePeople = (enabled = true) => useQuery(everyone(enabled))
const active = (all: Person[]) => all.filter((p) => p.active)
export const useActivePeople = (enabled = true) => useQuery({ ...everyone(enabled), select: active })
/** They can sign in, and open nothing. */
export const inNoDepartment = (p: Person) => p.active && !p.is_admin && p.departments.length === 0

/** Every change to access or work can touch any page, so everything is read again. */
function useAsk<B, R = { pending: boolean }>(send: (b: B) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation<R, Error, B>({ mutationFn: send, onSuccess: () => qc.invalidateQueries() })
}
export const checkChange = (c: Change) => portalApi.post<Checked>(`${URL}/check`, c)
export const useSendChange = () => useAsk((c: Change) => portalApi.put<{ pending: boolean }>(URL, c))
export const useAddPerson = () => useAsk((b: { first_name: string; last_name: string; email: string; departments: InDepartment[] }) => portalApi.post<{ pending: boolean }>('/members', b))
export const useChangePerson = (id: string) =>
  useAsk((b: { departments: InDepartment[]; reason?: string }) => portalApi.put<{ pending: boolean }>(`/members/${id}/departments`, b))

/** Changes to people that wait for a second person, by person. */
export const usePeopleWaiting = () => useQuery({
  queryKey: ['institution', 'users', 'pending'], refetchInterval: poll60s,
  queryFn: () => portalApi.get<{ id: string; action_category: string; payload: { member_id?: string } | null }[]>('/members/pending'),
})
/** What an administrator can ask for one person. Each needs a second person, except sending the invitation again. */
export const usePersonAct = (id: string) => useAsk((b: { what: 'deactivate' | 'reactivate' | 'reset-password' | 'resend-invite' } | { what: 'rename'; full_name?: string; email?: string }) =>
  (b.what === 'rename' ? portalApi.patch<{ message?: string }>(`/members/${id}`, { full_name: b.full_name, email: b.email }) : portalApi.post<{ message?: string }>(`/members/${id}/${b.what}`, {})))

export const useCases = (id: string, enabled = true) => useQuery({ queryKey: [...KEY, 'cases', id], enabled, retry: false, queryFn: () => portalApi.get<Cases>(`/members/${id}/cases`) })
export const handOver = (id: string, b: { to: string | null; reason?: string; only_check?: boolean }) => portalApi.post<HandedOver>(`/members/${id}/hand-over`, b)
export const useHandOver = (id: string) => useAsk((b: { to: string | null; reason?: string }) => handOver(id, b))

// ── every day ───────────────────────────────────────────────────────────────

export interface Staff { id: string; name: string; role: Role; away: boolean; until: string | null; requests: number; steps: number; late: number }
export interface Mine {
  shared: boolean; holders: boolean; me: { away: boolean; until: string | null } | null
  departments: { key: string; name: string; role: Role | null; leads: boolean; give: Give; offers: boolean; deals: boolean; people: Staff[] }[]
}
/** My departments and who is away. Empty with an older API. */
export function useMine(): Mine {
  const { data } = useQuery({ queryKey: [...KEY, 'mine'], queryFn: () => portalApi.get<Mine>(`${URL}/mine`), staleTime: 60_000, retry: false })
  return data ?? { shared: false, holders: false, me: null, departments: [] }
}
export interface RequestScore { received: number; offered: number; declined: number; won: number; late: number; waiting: number; hours_to_offer: number | string | null }
export interface StepScore { started: number; done: number; open: number; late: number; sent_back: number; hours: number | string | null; client_hours: number | string | null }
type Of<S> = (S & { people: (S & { name: string | null })[] }) | null
export interface Results { days: number; departments: { key: string; name: string; requests: Of<RequestScore>; steps: Of<StepScore> }[] }
export const useResults = (days: number, enabled: boolean) =>
  useQuery({ queryKey: [...KEY, 'results', days], enabled, queryFn: () => portalApi.get<Results>(`${URL}/results?days=${days}`) })
export const useAway = () => useAsk((b: { member_id?: string; away: boolean; until?: string | null; pass_on?: boolean }) => portalApi.put<{ passed_on: number }>(`${URL}/away`, b))

/** Where one request is, and what the signed-in person can do about it. */
export interface RequestDepartment {
  key: string; name: string; owner_id: string | null; owner: string | null; mine: boolean; due_at: string | null; late: boolean; auto: boolean
  rule: number | null; met: Seen[] | null
  can_take: boolean; can_give: boolean; can_move: boolean; can_put_back: boolean; can_offer: boolean; can_check: boolean
}
type What = 'placed' | 'given' | 'taken' | 'put_back' | 'moved' | 'handed_over' | 'late' | 'offered'
interface Happened { what: What; department: string; owner: string | null; by: string | null; reason: string | null; at: string }
export interface RequestDetail {
  department: RequestDepartment | null; departments: { key: string; name: string }[]; history: Happened[]
  people: { id: string; name: string; role: Role; away: boolean; until: string | null; can: boolean; waiting: number }[]
}
export const useRequestDepartment = (id: string) =>
  useQuery({ queryKey: [...KEY, 'request', id], retry: false, queryFn: () => portalApi.get<RequestDetail>(`${URL}/requests/${id}`) })
export interface Act { what: 'take' | 'give' | 'put_back' | 'move'; member_id?: string; department?: string; reason?: string }
/** After it the person may no longer see the request. */
export const useActOn = (id: string) => useAsk((b: Act) => portalApi.post(`${URL}/requests/${id}`, b))

const WHAT: Record<What, (h: Happened) => string> = {
  placed: (h) => `Went to ${h.department}`, given: (h) => `Given to ${h.owner ?? 'a colleague who has left'}`, taken: (h) => `${h.owner ?? 'A colleague'} took it`,
  put_back: () => 'Put back', moved: (h) => `Moved to ${h.department}`, handed_over: (h) => (h.owner ? `Handed over to ${h.owner}` : 'Handed back to the department'),
  late: () => 'No answer in time: the head was told', offered: (h) => (h.by ? `${h.by} made an offer` : 'An automatic offer was made'),
}
/** "Given to Ravi, by Anna: speaks Hindi" */
export const happened = (h: Happened) =>
  `${WHAT[h.what](h)}${h.by && !['taken', 'offered'].includes(h.what) ? `, by ${h.by}` : ''}${h.reason ? `: ${h.reason}` : ''}`

// ── where new requests go ───────────────────────────────────────────────────

export interface Policy {
  /** null: one shared list. The first rule that fits wins. */
  requests: { rules: { department: string; when: Condition[] }[]; default: string; hours: boolean } | null
  /** Who has a case may pass it on. */
  holders: boolean
  /** Administrators see every case. */
  admins: boolean
}
export interface Work {
  policy: Policy; live: { version_no: number; live_from: string; approved_by: string | null } | null; pending: Pending | null
  departments: { key: string; name: string }[]; fields: Field[]
  used_by: { kind: 'automatic_offer' | 'approval'; name: string; live: boolean; departments: string[] }[]
}
export interface Tried {
  days: number; requests_checked: number; rules: number[]; departments: { key: string; name: string; count: number }[]
  sample: { request_id: string; product_label: string; amount: number; currency: string; was: string | null; department: string; rule: number | null; met: Seen[] }[]
}
export const useWork = (enabled: boolean) => useQuery({ queryKey: [...KEY, 'work'], enabled, queryFn: () => portalApi.get<Work>(WORK) })
export const useSendWork = () => useAsk((b: { policy: Policy; reason?: string | null }) => portalApi.put<{ pending: boolean }>(WORK, b))
export const tryWork = (requests: NonNullable<Policy['requests']>) => portalApi.post<Tried>(`${WORK}/preview`, { requests })
export const useWorkPast = (enabled: boolean) => useQuery({ queryKey: [...KEY, 'work', 'history'], enabled, queryFn: () => portalApi.get<Past[]>(`${WORK}/history`) })

/** `id` keeps a row its own while it moves up and down. */
export interface DraftRule { id: number; department: string; when: DraftCond[] }
let next = 1
export const ruleId = () => next++
export const draftRules = (rules: { department: string; when: Condition[] }[]): DraftRule[] => rules.map((r) => ({ id: ruleId(), department: r.department, when: r.when.map(condDraft) }))
/** The rules to send, or a sentence saying what to fix. `call` names one: "Rule 2". */
export function readyRules(rules: DraftRule[], fields: Field[], call: (i: number) => string): { department: string; when: Condition[] }[] | string {
  const out: { department: string; when: Condition[] }[] = []
  for (const [i, r] of rules.entries()) {
    if (!r.department) return `${call(i)}: choose a department.`
    if (!r.when.length) return `${call(i)}: add a condition, or remove it.`
    const when: Condition[] = []
    for (const c of r.when) {
      const ready = condFrom(c, fields, call(i))
      if (typeof ready === 'string') return ready
      when.push(ready)
    }
    out.push({ department: r.department, when })
  }
  return out
}
