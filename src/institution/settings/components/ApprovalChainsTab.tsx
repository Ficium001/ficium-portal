/**
 * @component ApprovalChainsTab
 * @description
 *   Configuration surface for the configurable approval engine
 *   (inst:approvals). Institutions compose their own chains:
 *
 *     - Committees   — named voting bodies (quorum: count / fraction /
 *                      unanimous, chair tie-break, date-bounded membership
 *                      for rotation)
 *     - Templates    — ordered stage chains (single / dual / committee /
 *                      checklist / external hold), each stage carrying an
 *                      SLA and a breach behaviour. Activation is dual
 *                      control: the creator submits, a DIFFERENT admin
 *                      activates.
 *     - Routing      — the delegation-of-authority matrix (amount / risk
 *                      tier / product / secured → template), evaluated
 *                      top-down by priority. The simulator calls the
 *                      exact same evaluator production routing uses —
 *                      what you test is what will happen.
 *
 *   Coexists with the existing maker-checker (/approvals) — this tab
 *   configures the newer, richer engine used for committee-based and
 *   multi-stage decisions; existing dual-control flows are untouched.
 *
 * @dataSource useApprovalCommittees, useApprovalTemplates, useDoaRules,
 *             useSimulateRouting → ficium-portal-api /approval-engine/*
 * @owner Ficium Engineering
 */
import { currency } from '@/shared/lib/market'
import { useState, type ReactNode } from 'react'
import { Users, GitBranch, Plus, ChevronUp, ChevronDown, Trash2, UserPlus, Repeat } from 'lucide-react'
import {
  useApprovalCommittees, useCreateCommittee, useAddCommitteeMember, useEndCommitteeMembership,
  useApprovalTemplates, useCreateApprovalTemplate, useActivateTemplate,
  useDoaRules, useCreateDoaRule, useSimulateRouting,
  useDelegations, useCreateDelegation, useRevokeDelegation,
} from '@/institution/hooks/useApprovalEngine'
import { nameOf, useActivePeople } from '@/institution/departments/departments'
import { timeAllowed, useHours } from '@/institution/settings/lib/workCalendar'
import { MemberPickerModal } from '@/institution/components/MemberPickerModal'
import { ApprovalPerformance } from '@/institution/approval-chains/components/ApprovalPerformance'
import { SectionTabs } from '@/shared/components/SectionTabs'
import { useUrlTab } from '@/shared/lib/useUrlTab'
import { DataList, Sub } from '@/shared/ui/list/DataList'
import { PortalApiError } from '@/shared/lib/portalApi'
import { useTierChoices } from '@/institution/client-tiers/hooks'
import { Chips } from '@/institution/client-tiers/components/Conditions'
import { OFFERER, useChoices } from '@/institution/workflows/workflow'
import { Refused, WaitingChanges } from './WaitingChanges'
import type {
  Committee, StageDef, StageType, EntityType, DoaConditions, Delegation,
} from '@/institution/types/approvalEngine'
import {
  StatusBadge, EmptyState, InlineAlert,
  Btn, FormField, inputCls, Modal,
} from '@/institution/components/primitives'

const STAGE_TYPES: { value: StageType; label: string; hint: string }[] = [
  { value: 'single',        label: 'One person',      hint: 'One of them signs' },
  { value: 'dual',          label: 'Two people',      hint: 'Two of them sign' },
  { value: 'committee',     label: 'Committee',       hint: 'Quorum vote by a defined committee' },
  { value: 'checklist',     label: 'Checklist',       hint: 'Gated on required checks (e.g. legal)' },
  { value: 'external_hold', label: 'External hold',  hint: 'Waiting on outside sanction' },
]

/** Who in the department signs. */
const SIGNS = { checks: 'A checker or the head', head: 'Only the head' }

// ─────────────────────────────────────────────────────────────────────────────
// Sub-tabs within the tab (Committees / Templates / Routing)
// ─────────────────────────────────────────────────────────────────────────────

const SUBS = [
  { key: 'templates',   label: 'Approval steps' },
  { key: 'routing',     label: 'Routing' },
  { key: 'committees',  label: 'Committees' },
  { key: 'delegations', label: 'Cover for absences' },
  { key: 'performance', label: 'Performance' },
] as const
/** The line above each part: what it decides, and how to add one. */
function PartHeader({ subtitle, actions }: { subtitle: string; actions?: ReactNode }) {
  return <div className="flex flex-wrap items-start justify-between gap-3 mb-5"><p className="text-[14px] text-muted max-w-[62ch]">{subtitle}</p>{actions}</div>
}
const SUB_KEYS = SUBS.map((s) => s.key)

export function ApprovalChainsTab({ isAdmin }: { isAdmin: boolean }) {
  const [sub, setSub] = useUrlTab(SUB_KEYS)
  return (
    <>
      <SectionTabs idPrefix="credit-setup" label="Credit approval" active={sub} onChange={setSub} tabs={[...SUBS]} />
      <div role="tabpanel" id={`credit-setup-panel-${sub}`} aria-labelledby={`credit-setup-tab-${sub}`} className="mt-6">
        {sub === 'templates'   && <TemplatesSection isAdmin={isAdmin} />}
        {sub === 'routing'     && <RoutingSection isAdmin={isAdmin} />}
        {sub === 'committees'  && <CommitteesSection isAdmin={isAdmin} />}
        {sub === 'delegations' && <DelegationsSection isAdmin={isAdmin} />}
        {sub === 'performance' && <ApprovalPerformance />}
      </div>
    </>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Committees
// ─────────────────────────────────────────────────────────────────────────────

const ROLE_LABEL: Record<string, string> = {
  chair: 'Chair', vice_chair: 'Vice-chair', member: 'Member',
  secretary: 'Secretary', observer: 'Observer',
}

function quorumLabel(c: Committee): string {
  if (c.quorum_type === 'count') return `${c.quorum_value} votes`
  if (c.quorum_type === 'fraction') return `${Math.round(Number(c.quorum_value) * 100)}%+`
  return 'Unanimous'
}

function CommitteesSection({ isAdmin }: { isAdmin: boolean }) {
  const { data: committees = [], isLoading } = useApprovalCommittees()
  const [showCreate, setShowCreate] = useState(false)

  if (isLoading) return <p className="text-[13px] text-muted">Loading committees…</p>

  return (
    <div className="space-y-4">
      <PartHeader
        subtitle="Groups that decide by vote. Each membership has a start and an end, so people can rotate."
        actions={isAdmin && (
          <Btn icon={Plus} onClick={() => setShowCreate(true)}>New committee</Btn>
        )}
      />

      <WaitingChanges kinds={['approval.member_add', 'approval.member_end']} />

      {committees.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No committees yet"
          description="Single and dual-control stages don't need one — create a committee when a decision needs a quorum vote."
        />
      ) : (
        <div className="space-y-3">
          {committees.map((c) => (
            <CommitteeCard key={c.id} committee={c} isAdmin={isAdmin} />
          ))}
        </div>
      )}

      {showCreate && <CreateCommitteeModal onClose={() => setShowCreate(false)} />}
    </div>
  )
}

function CommitteeCard({ committee, isAdmin }: { committee: Committee; isAdmin: boolean }) {
  const addMember = useAddCommitteeMember(committee.id)
  const endMembership = useEndCommitteeMembership(committee.id)
  const { data: members = [] } = useActivePeople()
  const [pickerOpen, setPickerOpen] = useState(false)
  const [role, setRole] = useState<Committee['members'][number]['role']>('member')

  const active = committee.members.filter((m) => !m.valid_to || new Date(m.valid_to) >= new Date())
  const activeAuthUserIds = active.map((m) => m.member_id)

  const displayName = (authUserId: string) => {
    const person = members.find((m) => m.auth_user_id === authUserId)
    return person?.full_name || person?.email || authUserId
  }

  return (
    <div className="bg-white rounded-xl border border-line p-5">
      <div className="flex items-center justify-between">
        <p className="font-semibold text-ink text-[14px]">{committee.name}</p>
        <span className="inline-flex items-center rounded-full bg-ficium/8 text-ficium px-2.5 py-1 text-[13px] font-semibold">
          Quorum: {quorumLabel(committee)} · tie-break {committee.tie_break}
        </span>
      </div>

      <div className="mt-3 divide-y divide-ink/[0.06]">
        {active.map((m) => (
          <div key={m.id} className="flex items-center justify-between py-2 text-[13px]">
            <span className="text-ink truncate">{displayName(m.member_id)}</span>
            <span className="flex items-center gap-2">
              <span className="rounded bg-ink/4 px-1.5 py-0.5 text-[13px] text-muted">
                {ROLE_LABEL[m.role]}{!m.is_voting && ' · non-voting'}
              </span>
              {isAdmin && (
                <button
                  disabled={endMembership.isPending}
                  onClick={() => endMembership.mutate(m.id)}
                  className="text-[13px] text-red-600 hover:underline"
                >
                  End
                </button>
              )}
            </span>
          </div>
        ))}
        {active.length === 0 && (
          <p className="py-2 text-[13px] text-muted">No active members.</p>
        )}
      </div>

      <div className="mt-3 empty:hidden space-y-2"><Refused by={[addMember, endMembership]} /></div>

      {isAdmin && (
        <div className="mt-3 flex gap-2">
          <Btn
            variant="secondary"
            icon={UserPlus}
            onClick={() => setPickerOpen(true)}
          >
            Add member
          </Btn>
          <select
            className={inputCls}
            value={role}
            onChange={(e) => setRole(e.target.value as typeof role)}
          >
            {Object.entries(ROLE_LABEL).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </div>
      )}

      <MemberPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title={`Add to ${committee.name}`}
        excludeAuthUserIds={activeAuthUserIds}
        onSelect={(person) => {
          addMember.mutate({
            member_id: person.auth_user_id, role, is_voting: role !== 'secretary' && role !== 'observer',
            valid_from: new Date().toISOString().slice(0, 10),
          })
        }}
      />
    </div>
  )
}

function CreateCommitteeModal({ onClose }: { onClose: () => void }) {
  const create = useCreateCommittee()
  const [name, setName] = useState('')
  const [quorumType, setQuorumType] = useState<Committee['quorum_type']>('count')
  const [quorumValue, setQuorumValue] = useState('3')
  const [tieBreak, setTieBreak] = useState<Committee['tie_break']>('chair')

  return (
    <Modal open onClose={onClose} title="New committee">
      <div className="space-y-4">
        <FormField label="Name" required>
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)}
            placeholder="Credit Committee" />
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Quorum type">
            <select className={inputCls} value={quorumType}
              onChange={(e) => setQuorumType(e.target.value as typeof quorumType)}>
              <option value="count">Fixed count</option>
              <option value="fraction">Fraction</option>
              <option value="unanimous">Unanimous</option>
            </select>
          </FormField>
          {quorumType !== 'unanimous' && (
            <FormField label={quorumType === 'count' ? 'Votes required' : 'Fraction (0–1)'}>
              <input type="number" className={inputCls} value={quorumValue}
                step={quorumType === 'fraction' ? 0.05 : 1}
                onChange={(e) => setQuorumValue(e.target.value)} />
            </FormField>
          )}
        </div>
        <FormField label="Tie-break">
          <select className={inputCls} value={tieBreak}
            onChange={(e) => setTieBreak(e.target.value as typeof tieBreak)}>
            <option value="chair">Chair decides</option>
            <option value="reject">Reject</option>
            <option value="escalate">Escalate</option>
          </select>
        </FormField>
        <div className="flex justify-end gap-2 pt-2">
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
          <Btn
            disabled={!name || create.isPending}
            loading={create.isPending}
            onClick={() => create.mutate({
              name, description: null, quorum_type: quorumType,
              quorum_value: quorumType === 'unanimous' ? null : Number(quorumValue),
              tie_break: tieBreak, allow_abstain: true,
            }, { onSuccess: onClose })}
          >
            Create
          </Btn>
        </div>
      </div>
    </Modal>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Templates (stage builder)
// ─────────────────────────────────────────────────────────────────────────────

const STATUS_TONE: Record<string, 'active' | 'pending' | 'inactive'> = {
  active: 'active', draft: 'inactive', pending_activation: 'pending', retired: 'inactive',
}

function TemplatesSection({ isAdmin }: { isAdmin: boolean }) {
  const hours = useHours()
  const { data: templates = [] } = useApprovalTemplates()
  const { data: committees = [] } = useApprovalCommittees()
  const activate = useActivateTemplate()
  const [editing, setEditing] = useState(false)

  return (
    <div className="space-y-4">
      <PartHeader
        subtitle="The steps a facility or an offer goes through, and who decides each. A second administrator switches a new one on."
        actions={isAdmin && <Btn icon={Plus} onClick={() => setEditing(true)}>Add approval steps</Btn>}
      />

      <div className="empty:hidden"><Refused by={[activate]} /></div>
      {templates.length === 0 ? (
        <EmptyState icon={GitBranch} title="No approval steps yet"
          description="Add the steps a facility, an offer or an offer letter goes through, and who signs each." />
      ) : (
        <div className="space-y-3">
          {templates.map((t) => (
            <div key={t.id} className="bg-white rounded-xl border border-line p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold text-ink text-[14px]">
                    {t.name} <span className="text-[13px] text-muted font-normal">v{t.version}</span>
                  </p>
                  <p className="text-[13px] text-muted mt-0.5">
                    {t.entity_type.replace(/_/g, ' ')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={STATUS_TONE[t.status] ?? 'inactive'} label={t.status.replace(/_/g, ' ')} />
                  {isAdmin && (t.status === 'draft' || t.status === 'pending_activation') && (
                    <Btn size="sm" variant="secondary" loading={activate.isPending}
                      onClick={() => activate.mutate(t.id)}>
                      {t.status === 'draft' ? 'Submit' : 'Activate (2nd admin)'}
                    </Btn>
                  )}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {t.stages.map((s) => (
                  <span key={s.seq} className="flex items-center gap-1.5">
                    <span className="rounded-lg bg-ink/4 px-2 py-1 text-[13px] text-ink/70">
                      {s.seq}. {s.name}{s.signers ? `, ${s.signers}` : ''}{s.sla_hours ? ` · ${timeAllowed(s.sla_hours, hours)}` : ''}
                    </span>
                    {s.seq < t.stages.length && <span className="text-ink/25">→</span>}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {editing && (
        <TemplateBuilderModal committees={committees} onClose={() => setEditing(false)} />
      )}
    </div>
  )
}

function TemplateBuilderModal({
  committees, onClose,
}: { committees: Committee[]; onClose: () => void }) {
  const hours = useHours()
  const { departments } = useChoices()
  const nobody = { committee_id: null, department_key: null, department_role: 'checks' as const }
  const create = useCreateApprovalTemplate()
  const [name, setName] = useState('')
  const [entityType, setEntityType] = useState<EntityType>('facility')
  const [stages, setStages] = useState<StageDef[]>([])

  function addStage() {
    setStages((s) => [...s, {
      seq: s.length + 1, name: `Stage ${s.length + 1}`, stage_type: 'single',
      ...nobody, sla_hours: 48, on_sla_breach: 'notify',
    }])
  }
  function updateStage(i: number, patch: Partial<StageDef>) {
    setStages((s) => s.map((st, idx) => (idx === i ? { ...st, ...patch } : st)))
  }
  function removeStage(i: number) {
    setStages((s) => s.filter((_, idx) => idx !== i).map((st, idx) => ({ ...st, seq: idx + 1 })))
  }
  function moveStage(i: number, dir: -1 | 1) {
    const j = i + dir
    if (j < 0 || j >= stages.length) return
    setStages((s) => {
      const next = [...s]
      const a = next[i]
      const b = next[j]
      if (!a || !b) return s
      next[i] = b
      next[j] = a
      return next.map((st, idx) => ({ ...st, seq: idx + 1 }))
    })
  }

  const valid = name.length >= 2 && stages.length >= 1 && stages.every((s) => (s.stage_type === 'committee' ? s.committee_id : s.department_key))

  return (
    <Modal open onClose={onClose} title="Add approval steps" width="max-w-2xl">
      <div className="space-y-4">
        <div className="grid sm:grid-cols-2 gap-3">
          <FormField label="Name" required>
            <input className={inputCls} aria-label="Name" value={name} onChange={(e) => setName(e.target.value)}
              placeholder={`Secured lending > ${currency()} 5M`} />
          </FormField>
          <FormField label="Applies to">
            <select className={inputCls} value={entityType}
              onChange={(e) => setEntityType(e.target.value as EntityType)}>
              <option value="facility">Facility credit approval</option>
              <option value="bid">Marketplace bid</option>
              <option value="offer_letter">Offer letter release</option>
              <option value="countersign">Countersignature</option>
              <option value="investment_mandate">Investment mandate</option>
            </select>
          </FormField>
        </div>

        <div className="space-y-3 max-h-[45vh] overflow-y-auto pr-1">
          {stages.map((s, i) => (
            <div key={i} className="rounded-xl border border-ink/[0.08] p-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-ficium/10 text-[13px] font-bold text-ficium">
                    {s.seq}
                  </span>
                  <input
                    className="border-b border-transparent bg-transparent text-[13px] font-semibold text-ink focus:border-ficium focus:outline-hidden"
                    value={s.name} onChange={(e) => updateStage(i, { name: e.target.value })}
                  />
                </div>
                <div className="flex items-center gap-1 text-muted">
                  <button onClick={() => moveStage(i, -1)} aria-label="Move up"><ChevronUp className="w-3.5 h-3.5" /></button>
                  <button onClick={() => moveStage(i, 1)} aria-label="Move down"><ChevronDown className="w-3.5 h-3.5" /></button>
                  <button onClick={() => removeStage(i)} aria-label="Remove" className="text-red-500"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
              <div className="mt-2.5 grid sm:grid-cols-2 items-start gap-2.5 text-[13px]">
                <select className={inputCls} value={s.stage_type}
                  onChange={(e) => updateStage(i, {
                    stage_type: e.target.value as StageType, ...(e.target.value === 'committee' ? { committee_id: null, department_key: null, department_role: null } : s.department_key ? { committee_id: null } : nobody),
                  })}>
                  {STAGE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
                {s.stage_type === 'committee' ? (
                  <select className={inputCls} value={s.committee_id ?? ''}
                    onChange={(e) => updateStage(i, { committee_id: e.target.value || null })}>
                    <option value="">Select committee…</option>
                    {committees.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                ) : (
                  <select className={inputCls} aria-label="Department that signs" value={s.department_key ?? ''}
                    onChange={(e) => updateStage(i, { department_key: e.target.value })}>
                    <option value="" disabled>Department that signs…</option>
                    {departments.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}
                    <option value={OFFERER}>The department that made the offer</option>
                  </select>
                )}
                {s.stage_type !== 'committee' && (
                  <select className={inputCls} aria-label="Who in it signs" value={s.department_role ?? 'checks'} onChange={(e) => updateStage(i, { department_role: e.target.value as 'checks' | 'head' })}>
                    {Object.entries(SIGNS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                  </select>
                )}
                <div>
                  <input type="number" min={1} className={inputCls} placeholder="Hours allowed" aria-label="Hours allowed"
                    value={s.sla_hours ?? ''}
                    onChange={(e) => updateStage(i, { sla_hours: e.target.value ? Number(e.target.value) : null })} />
                  {!!s.sla_hours && s.sla_hours > 0 && <p className="mt-1 text-[13px] text-muted">{timeAllowed(s.sla_hours, hours)}</p>}
                </div>
                <select className={inputCls} value={s.on_sla_breach}
                  onChange={(e) => updateStage(i, { on_sla_breach: e.target.value as StageDef['on_sla_breach'] })}>
                  <option value="notify">Notify on breach</option>
                  <option value="auto_reject">Auto-reject</option>
                  <option value="escalate">Escalate</option>
                </select>
              </div>
            </div>
          ))}
          {departments.length === 0 && <InlineAlert variant="warning">Your bank has no departments yet. Add the one that decides on credit first, in People and departments.</InlineAlert>}
          <button onClick={addStage}
            className="w-full rounded-xl border border-dashed border-ink/15 py-2.5 text-[13px] font-semibold text-muted hover:border-ficium hover:text-ficium">
            + Add stage
          </button>
        </div>

        {create.isError && <InlineAlert variant="error">{create.error.message}</InlineAlert>}
        <div className="flex justify-end gap-2 pt-2">
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
          <Btn
            disabled={!valid || create.isPending}
            loading={create.isPending}
            onClick={() => create.mutate({ name, entity_type: entityType, stages }, { onSuccess: onClose })}
          >
            Save draft
          </Btn>
        </div>
      </div>
    </Modal>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Routing (DoA matrix + simulator)
// ─────────────────────────────────────────────────────────────────────────────

function conditionPills(c: DoaConditions, departments: { key: string; name: string }[]): string[] {
  const pills: string[] = []
  if (c.amount_min != null) pills.push(`≥ ${Number(c.amount_min).toLocaleString()}`)
  if (c.amount_max != null) pills.push(`≤ ${Number(c.amount_max).toLocaleString()}`)
  if (c.risk_tiers?.length) pills.push(`Tier ${c.risk_tiers.join('/')}`)
  if (c.departments?.length) pills.push(`Offer by ${c.departments.map((k) => departments.find((d) => d.key === k)?.name ?? 'a department that no longer exists').join(' or ')}`)
  if (c.secured === true) pills.push('Secured')
  if (c.secured === false) pills.push('Unsecured')
  return pills.length ? pills : ['Catch-all']
}

function RoutingSection({ isAdmin }: { isAdmin: boolean }) {
  const hours = useHours()
  const [entityType, setEntityType] = useState<EntityType>('facility')
  const { data: rules = [] } = useDoaRules(entityType)
  const { data: templates = [] } = useApprovalTemplates()
  const createRule = useCreateDoaRule(entityType)
  const simulate = useSimulateRouting()

  const [priority, setPriority] = useState('10')
  const [amountMax, setAmountMax] = useState('')
  const [secured, setSecured] = useState<'any' | 'yes' | 'no'>('any')
  const [templateId, setTemplateId] = useState('')
  const [tiers, setTiers] = useState<string[]>([])
  const choices = useTierChoices()
  const { departments } = useChoices()
  const offers = departments.filter((d) => d.offers)
  const [by, setBy] = useState<string[]>([])
  const [simBy, setSimBy] = useState('')

  const [simAmount, setSimAmount] = useState('')
  const [simTier, setSimTier] = useState('')
  const [simSecured, setSimSecured] = useState<'yes' | 'no'>('no')

  const activeTemplates = templates.filter((t) => t.status === 'active' && t.entity_type === entityType)

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
      <div className="space-y-4">
        <PartHeader subtitle="Rules evaluate top-down; first match wins. The catch-all (priority 9999) is pinned." />

        <select className={inputCls + ' max-w-xs'} value={entityType}
          onChange={(e) => setEntityType(e.target.value as EntityType)}>
          <option value="facility">Facility credit approval</option>
          <option value="bid">Marketplace bids</option>
          <option value="offer_letter">Offer letters</option>
          <option value="investment_mandate">Investment mandates</option>
        </select>

        <WaitingChanges kinds={['approval.rule_add']} />

        <div className="space-y-2">
          {rules.map((r) => (
            <div key={r.id} className={`flex items-center justify-between rounded-xl border p-3 ${
              r.priority === 9999 ? 'border-dashed border-ink/12 bg-ink/[0.015]' : 'border-line bg-white'
            }`}>
              <div className="flex items-center gap-3">
                <span className="w-9 text-[13px] text-muted">#{r.priority}</span>
                <div className="flex flex-wrap gap-1">
                  {conditionPills(r.conditions, departments).map((p, i) => (
                    <span key={i} className="rounded-full bg-ficium/8 text-ficium px-2 py-0.5 text-[13px]">{p}</span>
                  ))}
                </div>
              </div>
              <span className="text-[13px] font-semibold text-ink">→ {r.template_name}</span>
            </div>
          ))}
        </div>

        {isAdmin && (
          <div className="rounded-xl border border-dashed border-ink/12 p-3.5">
            <p className="mb-2 text-[13px] font-bold text-muted">Add rule</p>
            <div className="flex flex-wrap items-end gap-2">
              <FormField label="Priority"><input type="number" min={1} max={9998} className={inputCls + ' w-20'}
                value={priority} onChange={(e) => setPriority(e.target.value)} /></FormField>
              <FormField label={`Max amount (${currency()})`}><input type="number" className={inputCls + ' w-36'}
                value={amountMax} onChange={(e) => setAmountMax(e.target.value)} placeholder="any" /></FormField>
              <FormField label="Secured">
                <select className={inputCls} value={secured} onChange={(e) => setSecured(e.target.value as typeof secured)}>
                  <option value="any">Any</option><option value="yes">Secured</option><option value="no">Unsecured</option>
                </select>
              </FormField>
              <FormField label="Client tier" hint="None picked: any tier.">
                <div role="group" aria-label="Client tier" className="flex flex-wrap gap-1.5">
                  {choices.map((t) => {
                    const on = tiers.includes(t.code)
                    return (
                      <button key={t.code} type="button" aria-pressed={on}
                        onClick={() => setTiers(on ? tiers.filter((x) => x !== t.code) : [...tiers, t.code].sort())}
                        className={`rounded-full border px-2.5 py-1 text-[13px] ${on ? 'border-ficium bg-ficium text-white' : 'border-line bg-white text-ink'}`}>{t.label}</button>
                    )
                  })}
                </div>
              </FormField>
              {offers.length > 1 && (
                <FormField label="Who made the offer" hint="None picked: any department.">
                  <Chips all={offers.map((d) => d.key)} on={by} label="Who made the offer" name={(k) => offers.find((d) => d.key === k)!.name} onChange={setBy} />
                </FormField>
              )}
              <FormField label="Route to">
                <select className={inputCls + ' min-w-48'} value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
                  <option value="">Select template…</option>
                  {activeTemplates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </FormField>
              <Btn
                disabled={!templateId || createRule.isPending}
                loading={createRule.isPending}
                onClick={() => {
                  const conditions: DoaConditions = {}
                  if (amountMax) conditions.amount_max = Number(amountMax)
                  if (tiers.length) conditions.risk_tiers = tiers
                  if (by.length) conditions.departments = by
                  if (secured !== 'any') conditions.secured = secured === 'yes'
                  createRule.mutate({ priority: Number(priority), conditions, template_id: templateId },
                    { onSuccess: () => { setAmountMax(''); setSecured('any'); setTiers([]); setBy([]); setTemplateId('') } })
                }}
              >
                Add
              </Btn>
            </div>
            <div className="mt-3 empty:hidden"><Refused by={[createRule]} /></div>
          </div>
        )}
      </div>

      <aside className="h-fit rounded-xl border border-line bg-white p-4">
        <p className="font-semibold text-ink text-[13px]">Simulator</p>
        <p className="text-[13px] text-muted mt-0.5">Runs the exact production evaluator.</p>
        <div className="mt-3 space-y-2.5">
          <FormField label={`Amount (${currency()})`}><input type="number" className={inputCls}
            value={simAmount} onChange={(e) => setSimAmount(e.target.value)} /></FormField>
          <FormField label="Client tier">
            <select className={inputCls} value={simTier} onChange={(e) => setSimTier(e.target.value)}>
              <option value="">Not known</option>
              {choices.map((t) => <option key={t.code} value={t.code}>{t.label}</option>)}
            </select>
          </FormField>
          {offers.length > 1 && (
            <FormField label="Who made the offer">
              <select className={inputCls} aria-label="Who made the offer" value={simBy} onChange={(e) => setSimBy(e.target.value)}>
                <option value="">Not known</option>{offers.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}
              </select>
            </FormField>
          )}
          <FormField label="Secured">
            <select className={inputCls} value={simSecured} onChange={(e) => setSimSecured(e.target.value as typeof simSecured)}>
              <option value="no">Unsecured</option><option value="yes">Secured</option>
            </select>
          </FormField>
          <Btn className="w-full" loading={simulate.isPending}
            onClick={() => simulate.mutate({
              entity_type: entityType,
              amount: simAmount ? Number(simAmount) : undefined,
              risk_tier: simTier || undefined,
              department: simBy || undefined,
              secured: simSecured === 'yes',
            })}
          >
            Test routing
          </Btn>
        </div>

        {simulate.data?.template && (
          <div className="mt-3 rounded-lg bg-emerald-50 p-3 text-[13px]">
            <p className="text-emerald-700 text-[13px]">Matched rule #{simulate.data.rule_priority}</p>
            <p className="font-semibold text-ink">{simulate.data.template.name}</p>
            <ol className="mt-1 space-y-0.5 text-[13px] text-muted">
              {simulate.data.template.stages.map((s) => (
                <li key={s.seq}>{s.seq}. {s.name}{s.sla_hours ? ` (${timeAllowed(s.sla_hours, hours)})` : ''}</li>
              ))}
            </ol>
          </div>
        )}
        {simulate.isError && (
          <InlineAlert variant="error">No rule matched — the catch-all is missing.</InlineAlert>
        )}
      </aside>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Delegations
// ─────────────────────────────────────────────────────────────────────────────

function DelegationsSection({ isAdmin }: { isAdmin: boolean }) {
  const { data: delegations = [], isLoading } = useDelegations()
  const { data: members = [] } = useActivePeople()
  const revoke = useRevokeDelegation()
  const [showCreate, setShowCreate] = useState(false)

  const displayName = (authUserId: string) => {
    const person = members.find((m) => m.auth_user_id === authUserId)
    return person?.full_name || person?.email || authUserId
  }

  const isActive = (d: Delegation) => {
    const now = new Date()
    return new Date(d.valid_from) <= now && now <= new Date(d.valid_to)
  }

  const state = (d: Delegation) => (isActive(d) ? 'Active' : new Date(d.valid_from) > new Date() ? 'Upcoming' : 'Ended')

  const fmt = (iso: string) =>
    new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

  return (
    <div className="space-y-4">
      <PartHeader
        subtitle="Let someone decide for a colleague who is away, for a fixed time."
        actions={isAdmin && (
          <Btn icon={Plus} onClick={() => setShowCreate(true)}>New delegation</Btn>
        )}
      />

      <WaitingChanges kinds={['approval.cover_add']} />
      <Refused by={[revoke]} />

      <DataList id="delegations" label="Cover for absences" items={delegations} loading={isLoading} rowKey={(d) => d.id} initialSort={{ key: 'to', dir: 'desc' }}
        search={(d) => `${displayName(d.to_member)} ${displayName(d.from_member)} ${d.reason}`} searchHint="Search people or reason"
        filters={[{ key: 'state', label: 'Status', options: ['Active', 'Upcoming', 'Ended'].map((v) => ({ value: v, label: v })), test: (d, v) => state(d) === v }]}
        columns={[
          { key: 'who', label: 'Decides', sort: (d) => displayName(d.to_member), cell: (d) => <>{displayName(d.to_member)}<Sub>for {displayName(d.from_member)}</Sub></> },
          { key: 'why', label: 'Reason', cell: (d) => <>{d.reason}{d.scope !== 'all' && <Sub>Only {d.scope}</Sub>}</> },
          { key: 'from', label: 'From', sort: (d) => d.valid_from, cell: (d) => fmt(d.valid_from) },
          { key: 'to', label: 'To', sort: (d) => d.valid_to, cell: (d) => fmt(d.valid_to) },
          { key: 'state', label: 'Status', sort: state, cell: (d) => <StatusBadge status={state(d) === 'Active' ? 'active' : state(d) === 'Upcoming' ? 'pending' : 'inactive'} label={state(d)} /> },
        ]}
        rowActions={(d) => isAdmin && isActive(d) ? <Btn size="sm" variant="secondary" onClick={() => revoke.mutate(d.id)}>Revoke</Btn> : null}
        empty={<EmptyState icon={Repeat} title="Nobody is covering for anyone" description="When someone is away, let a colleague decide for them for a fixed time instead of sharing a sign-in." />} />

      {showCreate && <CreateDelegationModal onClose={() => setShowCreate(false)} />}
    </div>
  )
}

function CreateDelegationModal({ onClose }: { onClose: () => void }) {
  const create = useCreateDelegation()
  const [fromPickerOpen, setFromPickerOpen] = useState(false)
  const [toPickerOpen, setToPickerOpen] = useState(false)
  const [fromMember, setFromMember] = useState<{ auth_user_id: string; label: string } | null>(null)
  const [toMember, setToMember] = useState<{ auth_user_id: string; label: string } | null>(null)
  const [reason, setReason] = useState('')
  const [validFrom, setValidFrom] = useState('')
  const [validTo, setValidTo] = useState('')
  const [error, setError] = useState<string | null>(null)

  const canSubmit =
    !!fromMember && !!toMember && fromMember.auth_user_id !== toMember.auth_user_id &&
    reason.trim() !== '' && !!validFrom && !!validTo && !create.isPending

  const submit = () => {
    if (!canSubmit || !fromMember || !toMember) return
    setError(null)
    create.mutate({
      from_member: fromMember.auth_user_id,
      to_member:   toMember.auth_user_id,
      reason:      reason.trim(),
      valid_from:  new Date(validFrom).toISOString(),
      valid_to:    new Date(validTo).toISOString(),
    }, {
      onSuccess: onClose,
      onError: (e) => setError(e instanceof PortalApiError ? e.message : 'Could not create the delegation.'),
    })
  }

  return (
    <Modal open onClose={onClose} title="New delegation">
      <div className="space-y-4">
        {error && <InlineAlert variant="error">{error}</InlineAlert>}

        <FormField label="Delegating from" required hint="The person whose approval authority is being covered.">
          <button
            type="button"
            onClick={() => setFromPickerOpen(true)}
            className={`${inputCls} text-left ${fromMember ? 'text-ink' : 'text-muted'}`}
          >
            {fromMember?.label ?? 'Choose a person…'}
          </button>
        </FormField>

        <FormField label="Delegating to" required hint="The person who will act on their behalf.">
          <button
            type="button"
            onClick={() => setToPickerOpen(true)}
            className={`${inputCls} text-left ${toMember ? 'text-ink' : 'text-muted'}`}
          >
            {toMember?.label ?? 'Choose a person…'}
          </button>
        </FormField>

        {fromMember && toMember && fromMember.auth_user_id === toMember.auth_user_id && (
          <InlineAlert variant="error">A person cannot delegate to themselves.</InlineAlert>
        )}

        <FormField label="Reason" required>
          <input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)}
            placeholder="Annual leave, 8–15 July" />
        </FormField>

        <div className="grid grid-cols-2 gap-3">
          <FormField label="Valid from" required>
            <input type="datetime-local" className={inputCls} value={validFrom}
              onChange={(e) => setValidFrom(e.target.value)} />
          </FormField>
          <FormField label="Valid to" required>
            <input type="datetime-local" className={inputCls} value={validTo}
              onChange={(e) => setValidTo(e.target.value)} />
          </FormField>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
          <Btn disabled={!canSubmit} loading={create.isPending} onClick={submit}>
            Create
          </Btn>
        </div>
      </div>

      <MemberPickerModal
        open={fromPickerOpen}
        onClose={() => setFromPickerOpen(false)}
        title="Who is delegating their authority?"
        onSelect={(m) => setFromMember({ auth_user_id: m.auth_user_id, label: nameOf(m) })}
      />
      <MemberPickerModal
        open={toPickerOpen}
        onClose={() => setToPickerOpen(false)}
        title="Who is receiving delegated authority?"
        onSelect={(m) => setToMember({ auth_user_id: m.auth_user_id, label: nameOf(m) })}
      />
    </Modal>
  )
}
