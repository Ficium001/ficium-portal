/** Sections inside a bank (ficium-portal-api /institution/sections): shapes, words, and the form's draft. */
import { condDraft, condFrom, type Condition, type DraftCond, type Field, type Seen } from '@/institution/client-tiers/lib/tiers'

type Give = 'turn' | 'least' | 'open' | 'head'
interface Late { hours: number; then: { hours: number; to: string } | null }
interface WorkHours { days: number[]; from: string; to: string; closed: string[] }
export interface Section {
  key: string; name: string; people: string[]; heads: string[]; give: Give; see: 'section' | 'own'; offer: 'anyone' | 'owner'
  auto: boolean; tell: 'owner' | 'everyone' | 'heads'; late: Late | null
}
export interface Policy {
  sections: Section[]
  /** The first rule that fits wins. */
  rules: { section: string; when: Condition[] }[]
  default: string
  others: 'all' | 'default' | 'none'; admins: boolean; pass_on: 'heads' | 'anyone'; deals: 'all' | 'section'
  hours: WorkHours | null
}

export interface Person { id: string; name: string; email: string; team: string | null; is_admin: boolean; prices: boolean }
export interface SetUp {
  live: { version_no: number; policy: Policy; live_from: string; approved_by: string | null } | null
  ever_set: boolean
  pending: { action_id: string; effect: string | null; reason: string | null; maker_name: string | null; created_at: string } | null
  fields: Field[]; people: Person[]; starter: Policy
  used_by: { kind: 'automatic_offer' | 'approval'; name: string; live: boolean; sections: string[] }[]
}
export interface Preview {
  days: number; requests_checked: number; left_out: string[]; rules: number[]
  sections: { key: string; name: string; count: number }[]
  sample: { request_id: string; product_label: string; amount: number; currency: string; was: string | null; section: string; rule: number | null; met: Seen[] }[]
}
export interface Version {
  version_no: number; is_live: boolean; live_from: string; shared_list: boolean; asked_by: string | null; approved_by: string | null
  changes: { field: string; before: string | null; after: string | null }[] | null
}

/** Where one request is, and what the signed-in person can do about it. */
export interface RequestSection {
  key: string; name: string; owner_id: string | null; owner: string | null; mine: boolean; due_at: string | null; late: boolean; auto: boolean
  rule: number | null; met: Seen[] | null; can_take: boolean; can_give: boolean; can_move: boolean; can_put_back: boolean; can_offer: boolean
}
export interface Staff { id: string; name: string; away: boolean; until: string | null; waiting: number; can: boolean | null; head: boolean }
export interface RequestDetail {
  section: RequestSection | null; people: Staff[]; sections: { key: string; name: string }[]
  history: { what: 'placed' | 'given' | 'taken' | 'put_back' | 'moved' | 'late' | 'offered'; section_name: string; owner: string | null; by: string | null; reason: string | null; at: string }[]
}
export interface Mine {
  on: boolean; me: { away: boolean; until: string | null } | null
  sections: { key: string; name: string; member: boolean; head: boolean; give: Give; people: Staff[] }[]
}
interface Score { received: number; offered: number; declined: number; won: number; late: number; waiting: number; hours_to_offer: number | string | null }
export interface Results { days: number; sections: (Score & { key: string; name: string; people: (Score & { name: string | null })[] })[] }

// ── words ───────────────────────────────────────────────────────────────────

export const GIVE: Record<Give, string> = {
  turn: 'Give them in turn', least: 'Give them to who has the fewest waiting', open: 'Whoever is free takes them', head: 'The head of section gives them',
}
export const SEE = { section: 'Every request of the section', own: 'Their own, and those nobody has yet' }
export const OFFER = { anyone: 'Anyone in the section', owner: 'Only the person who has the request, or the head' }
export const TELL = { owner: 'The person who gets it', everyone: 'Everyone in the section', heads: 'The heads of section' }
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function lateWords(s: Section, all: Section[]): string {
  if (!s.late) return 'No time limit'
  const to = s.late.then && all.find((x) => x.key === s.late!.then!.to)?.name
  return `Late after ${s.late.hours} hours: the head is told${s.late.then ? `, and ${s.late.then.hours} hours later it moves to ${to}` : ''}`
}
export const hoursWords = (h: WorkHours | null) =>
  !h ? 'Day and night' : `${[...h.days].sort().map((d) => DAYS[d - 1]).join(', ')}, ${h.from} to ${h.to}${h.closed.length ? `. Closed on ${h.closed.join(', ')}` : ''}`

const WHAT: Record<RequestDetail['history'][number]['what'], (h: RequestDetail['history'][number]) => string> = {
  placed: (h) => `Went to ${h.section_name}`, given: (h) => `Given to ${h.owner ?? 'a colleague who has left'}`, taken: (h) => `${h.owner ?? 'A colleague'} took it`,
  put_back: () => 'Put back', moved: (h) => `Moved to ${h.section_name}`, late: () => 'No answer in time: the head was told',
  offered: (h) => (h.by ? `${h.by} made an offer` : 'An automatic offer was made'),
}
/** "Given to Ravi, by Anna: speaks Hindi" */
export const stepWords = (h: RequestDetail['history'][number]) =>
  `${WHAT[h.what](h)}${h.by && !['taken', 'offered'].includes(h.what) ? `, by ${h.by}` : ''}${h.reason ? `: ${h.reason}` : ''}`

// ── the form ────────────────────────────────────────────────────────────────

/** `id` keeps a row its own while it moves up and down. */
interface DraftRule { id: number; section: string; when: DraftCond[] }
export interface Draft extends Omit<Policy, 'rules' | 'sections'> {
  sections: (Omit<Section, 'late'> & { late: { hours: string; move: boolean; more: string; to: string } | null })[]
  rules: DraftRule[]
}
let next = 1
export const ruleId = () => next++

export function toDraft(p: Policy): Draft {
  return {
    ...p, hours: p.hours && { ...p.hours, closed: p.hours.closed ?? [] },
    sections: p.sections.map((s) => ({ ...s, late: s.late && { hours: String(s.late.hours), move: !!s.late.then, more: String(s.late.then?.hours ?? s.late.hours), to: s.late.then?.to ?? '' } })),
    rules: p.rules.map((r) => ({ id: ruleId(), section: r.section, when: r.when.map(condDraft) })),
  }
}

/** The set-up to send, or a sentence saying what to fix. The server checks the rest and says so in words. */
export function toPolicy(d: Draft, fields: Field[]): Policy | string {
  const sections: Section[] = []
  for (const s of d.sections) {
    const name = s.name.trim()
    if (!name) return 'Give every section a name.'
    if (!s.people.length && !s.heads.length) return `${name}: add at least one person.`
    let late: Late | null = null
    if (s.late) {
      const hours = Number(s.late.hours), more = Number(s.late.more)
      if (!hours) return `${name}: say after how many hours a request is late.`
      if (s.late.move && (!more || !s.late.to)) return `${name}: say when a late request moves, and where.`
      late = { hours, then: s.late.move ? { hours: more, to: s.late.to } : null }
    }
    sections.push({ ...s, name, late })
  }
  const rules: Policy['rules'] = []
  for (const [i, r] of d.rules.entries()) {
    if (!r.when.length) return `Rule ${i + 1}: add a condition, or remove the rule.`
    const when: Condition[] = []
    for (const c of r.when) {
      const ready = condFrom(c, fields, `Rule ${i + 1}`)
      if (typeof ready === 'string') return ready
      when.push(ready)
    }
    rules.push({ section: r.section, when })
  }
  return { ...d, sections, rules }
}

/** A key that never changes, even when the section is renamed: rules point at it. */
export function newSection(d: Draft): Draft['sections'][number] {
  const used = new Set(d.sections.map((s) => s.key))
  let n = d.sections.length + 1
  while (used.has(`section_${n}`)) n++
  return { key: `section_${n}`, name: '', people: [], heads: [], give: 'turn', see: 'section', offer: 'anyone', auto: true, tell: 'owner', late: null }
}
/** What pointed at it goes to the first section left; its rules go with it. */
export function removeSection(d: Draft, key: string): Draft {
  const sections = d.sections.filter((s) => s.key !== key).map((s) => (s.late?.to === key ? { ...s, late: { ...s.late, move: false, to: '' } } : s))
  return { ...d, sections, rules: d.rules.filter((r) => r.section !== key), default: d.default === key ? sections[0]!.key : d.default }
}
