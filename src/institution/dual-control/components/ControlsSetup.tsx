/**
 * Setup › Controls — which actions need a second person (four-eyes).
 *
 * One switch per action, grouped by the screen it happens on. Every four-eyes check in
 * the portal is listed here, including the ones that live inside a module (autobid,
 * deals, document templates, approval chains, API keys), so this is the bank's complete
 * control register.
 *  - Switching on applies at once. "Turn all on" switches every control on.
 *  - Switching off is itself approved by a second admin; until then the row shows it
 *    as waiting, and "Keep on" withdraws the request.
 *  - Several at once: tick rows (or "Select all", or a screen's own tick box), then
 *    "Switch off selected" sends ONE request that a second admin approves as a whole.
 *    "Keep on" on any of them withdraws that whole request.
 *  - Locked rows say who locked them: the platform (every bank) or Ficium (this bank).
 * Every rule is enforced by the database (db/040, db/109); this screen only asks.
 */
import { useMemo, useState } from 'react'
import { Lock, ShieldCheck, ShieldOff } from 'lucide-react'
import {
  Btn, ConfirmModal, FilterPills, Fold, InlineAlert, SectionHeader, SkeletonCard, inputCls,
} from '@/institution/components/primitives'
import { PageFrame } from '@/shared/components/PageFrame'
import { PortalApiError } from '@/shared/lib/portalApi'
import {
  useDisableManyFourEyes, useEnableAllFourEyes, useFourEyesControls, useSetFourEyes,
} from '../hooks/useControls'
import type { FourEyesControl } from '../types'

function Switch({
  on, disabled, label, onChange,
}: { on: boolean; disabled: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={[
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ficium',
        'disabled:cursor-not-allowed disabled:opacity-60',
        on ? 'bg-ficium' : 'bg-ink/15',
      ].join(' ')}
    >
      <span
        aria-hidden
        className={[
          'inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none',
          on ? 'translate-x-[22px]' : 'translate-x-[2px]',
        ].join(' ')}
      />
    </button>
  )
}

/** A row can be ticked for "Switch off selected" when it is on, unlocked and not waiting. */
const selectable = (c: FourEyesControl) =>
  c.can_change && c.enabled && !c.locked && !c.pending_disable_action_id

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

function Row({
  c, busy, selected, showTick, onSelect, onAskOff, onTurnOn,
}: {
  c: FourEyesControl
  busy: boolean
  selected: boolean
  showTick: boolean
  onSelect: (c: FourEyesControl, on: boolean) => void
  onAskOff: (c: FourEyesControl) => void
  onTurnOn: (c: FourEyesControl) => void
}) {
  const waiting = !!c.pending_disable_action_id
  let status: string
  if (c.locked) {
    status = c.locked_reason
      ?? (c.locked_by === 'ficium' ? 'Locked on for your bank by Ficium.' : 'Always on.')
  } else if (waiting) {
    status = 'Switch-off is waiting for a second admin. Until then, a second person still approves.'
  } else if (c.enabled) {
    status = 'A second person approves before this takes effect.'
  } else {
    status = 'Takes effect straight away. Still recorded in the audit trail as one-person.'
  }

  return (
    <li className="flex items-start justify-between gap-4 py-3.5">
      <div className="flex min-w-0 items-start gap-3">
        {showTick && (
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 shrink-0 accent-ficium disabled:opacity-30"
            aria-label={`Select ${c.label}`}
            checked={selected}
            disabled={!selectable(c) || busy}
            onChange={(e) => onSelect(c, e.target.checked)}
          />
        )}
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-1.5 text-[13px] font-semibold text-ink">
            {c.label}
            {c.locked && <Lock className="h-3.5 w-3.5 text-muted" aria-label="Locked on" />}
            {c.locked && c.locked_by === 'ficium' && (
              <span className="rounded-full bg-ficium/10 px-2 py-0.5 text-[13px] font-semibold text-ficium">
                Set by Ficium
              </span>
            )}
          </p>
          <p className={`mt-0.5 text-[13px] leading-snug ${waiting ? 'text-amber-700' : 'text-muted'}`}>
            {status}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-3 pt-0.5">
        {waiting && c.can_change && (
          <Btn size="sm" variant="secondary" disabled={busy} onClick={() => onTurnOn(c)}>
            Keep on
          </Btn>
        )}
        <Switch
          on={c.enabled}
          label={`Four-eyes for ${c.label}`}
          disabled={c.locked || waiting || !c.can_change || busy}
          onChange={(on) => (on ? onTurnOn(c) : onAskOff(c))}
        />
      </div>
    </li>
  )
}

export function ControlsSetup() {
  const { data: controls, isLoading, isError } = useFourEyesControls()
  const setFourEyes = useSetFourEyes()
  const enableAll = useEnableAllFourEyes()
  const disableMany = useDisableManyFourEyes()
  const [confirmOff, setConfirmOff] = useState<FourEyesControl | null>(null)
  const [confirmMany, setConfirmMany] = useState(false)
  const [confirmAllOn, setConfirmAllOn] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [q, setQ] = useState('')
  const [show, setShow] = useState<'all' | 'on' | 'off'>('all')
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  const groups = useMemo(() => {
    const byScreen = new Map<string, FourEyesControl[]>()
    for (const c of controls ?? []) {
      byScreen.set(c.screen, [...(byScreen.get(c.screen) ?? []), c])
    }
    return [...byScreen.entries()]
  }, [controls])

  const all = controls ?? []
  const canChange = all.some((c) => c.can_change)
  const busy = setFourEyes.isPending || enableAll.isPending || disableMany.isPending
  const pickable = all.filter(selectable)
  const picked = all.filter((c) => selected.has(c.category) && selectable(c))
  const offCount = all.filter((c) => !c.enabled).length
  const allPicked = pickable.length > 0 && pickable.every((c) => selected.has(c.category))

  const toggle = (cs: FourEyesControl[], on: boolean) => setSelected((prev) => {
    const next = new Set(prev)
    for (const c of cs) {
      if (!selectable(c)) continue
      if (on) next.add(c.category)
      else next.delete(c.category)
    }
    return next
  })

  const fail = (e: unknown) => setNotice({
    kind: 'error',
    text: e instanceof PortalApiError ? e.message : 'The change was not saved. Try again.',
  })

  const run = (c: FourEyesControl, on: boolean) => {
    setNotice(null)
    setFourEyes.mutate({ category: c.category, on }, {
      onSuccess: () => {
        setConfirmOff(null)
        setNotice({
          kind: 'success',
          text: on
            ? `Four-eyes is on for "${c.label}".`
            : `Switch-off for "${c.label}" sent to a second admin for approval.`,
        })
      },
      onError: (e) => { setConfirmOff(null); fail(e) },
    })
  }

  const turnAllOn = () => {
    setNotice(null)
    enableAll.mutate(undefined, {
      onSuccess: (r) => {
        setConfirmAllOn(false)
        setNotice({
          kind: 'success',
          text: r.enabled.length
            ? `Four-eyes is on again for ${plural(r.enabled.length, 'action')}. Every control is on.`
            : 'Every control was already on.',
        })
      },
      onError: (e) => { setConfirmAllOn(false); fail(e) },
    })
  }

  const switchOffPicked = () => {
    setNotice(null)
    const n = picked.length
    disableMany.mutate(picked.map((c) => c.category), {
      onSuccess: () => {
        setConfirmMany(false)
        setSelected(new Set())
        setNotice({
          kind: 'success',
          text: `Switch-off for ${plural(n, 'action')} sent to a second admin as one request.`,
        })
      },
      onError: (e) => { setConfirmMany(false); fail(e) },
    })
  }

  const header = <SectionHeader title="Four-eyes controls" subtitle="Choose which actions need a second person to approve them. Locked controls stay on." />
  if (isLoading) return <PageFrame narrow>{header}<SkeletonCard /></PageFrame>
  if (isError || !controls) {
    return <PageFrame narrow>{header}<InlineAlert variant="error">Controls could not be loaded. Refresh the page to try again.</InlineAlert></PageFrame>
  }
  const matches = (c: FourEyesControl) => (show === 'all' || c.enabled === (show === 'on'))
    && `${c.label} ${c.screen}`.toLowerCase().includes(q.trim().toLowerCase())
  const shown = groups.map(([screen, items]) => [screen, items.filter(matches)] as const).filter(([, items]) => items.length > 0)

  return (
    <PageFrame narrow>
      {header}
      <div className="space-y-5">
      {!canChange && (
        <InlineAlert variant="info">Only institution admins can change controls.</InlineAlert>
      )}
      {notice && (
        <InlineAlert variant={notice.kind} onDismiss={() => setNotice(null)}>{notice.text}</InlineAlert>
      )}

      {canChange && (
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-y border-line bg-white py-3">
          <label className="flex items-center gap-2 text-[13px] font-semibold text-ink">
            <input
              type="checkbox"
              className="h-4 w-4 accent-ficium disabled:opacity-30"
              aria-label="Select all"
              checked={allPicked}
              disabled={!pickable.length || busy}
              onChange={(e) => toggle(pickable, e.target.checked)}
            />
            Select all
          </label>
          <span className="text-[13px] text-muted">
            {all.length - offCount} of {all.length} on
          </span>
          <div className="ml-auto flex flex-wrap gap-2">
            <Btn size="sm" variant="secondary" icon={ShieldCheck} disabled={!offCount || busy}
                 onClick={() => setConfirmAllOn(true)}>
              Turn all on
            </Btn>
            <Btn size="sm" variant="danger" icon={ShieldOff} disabled={!picked.length || busy}
                 onClick={() => setConfirmMany(true)}>
              {picked.length ? `Switch off selected (${picked.length})` : 'Switch off selected'}
            </Btn>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search actions" aria-label="Search actions" className={`${inputCls} sm:w-64`} />
        <FilterPills options={[{ key: 'all', label: 'All' }, { key: 'on', label: 'On' }, { key: 'off', label: 'Off' }]} value={show} onChange={setShow} />
      </div>
      {shown.length === 0 && <p className="border-y border-line py-10 text-center text-[14px] text-muted">No action matches.</p>}
      <div>
        {shown.map(([screen, items]) => {
          const pick = items.filter(selectable)
          return (
            <Fold key={screen} open title={screen} note={`${items.filter((c) => c.enabled).length} of ${items.length} on`}>
              {canChange && pick.length > 1 && (
                <label className="flex items-center gap-2 pb-2 text-[13px] text-muted">
                  <input type="checkbox" className="h-4 w-4 accent-ficium" aria-label={`Select all in ${screen}`} disabled={busy}
                    checked={pick.every((c) => selected.has(c.category))} onChange={(e) => toggle(pick, e.target.checked)} />
                  Select these {pick.length}
                </label>
              )}
              <ul className="divide-y divide-line">
                {items.map((c) => (
                  <Row key={c.category} c={c} busy={busy} showTick={canChange} selected={selected.has(c.category)}
                    onSelect={(x, on) => toggle([x], on)} onAskOff={setConfirmOff} onTurnOn={(x) => run(x, true)} />
                ))}
              </ul>
            </Fold>
          )
        })}
      </div>

      <ConfirmModal
        open={!!confirmOff}
        onClose={() => setConfirmOff(null)}
        onConfirm={() => confirmOff && run(confirmOff, false)}
        title={`Switch off four-eyes for "${confirmOff?.label ?? ''}"?`}
        description="A second admin must approve this. Once approved, this action takes effect as soon as one person does it, and is recorded as one-person in the audit trail."
        confirmLabel="Send for approval"
        variant="warning"
        isPending={setFourEyes.isPending}
      />

      <ConfirmModal
        open={confirmMany}
        onClose={() => setConfirmMany(false)}
        onConfirm={switchOffPicked}
        title={`Switch off four-eyes for ${plural(picked.length, 'action')}?`}
        description={`${picked.map((c) => c.label).join(' · ')}. One request goes to a second admin, who approves or rejects all of them together. Once approved, each takes effect as soon as one person does it, and is recorded as one-person in the audit trail.`}
        confirmLabel="Send for approval"
        variant="warning"
        isPending={disableMany.isPending}
      />

      <ConfirmModal
        open={confirmAllOn}
        onClose={() => setConfirmAllOn(false)}
        onConfirm={turnAllOn}
        title="Turn four-eyes on for every action?"
        description={`${plural(offCount, 'action')} will need a second person again, starting now. Any request waiting to switch one of them off is withdrawn.`}
        confirmLabel="Turn all on"
        variant="warning"
        isPending={enableAll.isPending}
      />
      </div>
    </PageFrame>
  )
}
