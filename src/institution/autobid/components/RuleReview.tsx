/**
 * RuleReview — a rule in full, in plain words. While a version waits for approval it shows what
 * differs from the approved one, and this is the only place to approve or reject it: nobody
 * decides on a rule they haven't opened. The decision names the version shown here, so another
 * one sent meanwhile is refused.
 */
import { useState } from 'react'
import { Check, Eye, X } from 'lucide-react'
import { Btn, ConfirmModal, InlineAlert } from '@/institution/components/primitives'
import { ChangeRows } from '@/institution/components/ChangeTable'
import { PortalApiError } from '@/shared/lib/portalApi'
import { useAutobidOverview, useDecideRule, usePreview, useRule } from '../hooks/useAutobid'
import { changedCells, comparable, ruleRows, sameGrid } from '../lib/describe'
import type { RuleDetail, RuleVersion } from '../types'
import { RateGridView } from './RateGridView'
import { RulePreview } from './RulePreview'

const words = (e: unknown, otherwise: string) => (e instanceof PortalApiError ? e.message : otherwise)

function Decide({ rule, version, onError }: { rule: RuleDetail['rule']; version: RuleVersion; onError: (m: string | null) => void }) {
  const decide = useDecideRule()
  const [rejecting, setRejecting] = useState(false)
  const [note, setNote] = useState('')
  const send = async (reject?: string) => {
    onError(null)
    try { await decide.mutateAsync({ id: rule.id, versionId: version.id, reject }) }
    catch (e) { onError(words(e, 'That did not work. Please retry.')) }
    setRejecting(false)
  }
  return (
    <>
      <Btn size="sm" icon={Check} onClick={() => send()} loading={decide.isPending && !rejecting}>Approve</Btn>
      <Btn size="sm" variant="secondary" icon={X} onClick={() => setRejecting(true)}>Reject</Btn>
      <ConfirmModal
        open={rejecting} onClose={() => setRejecting(false)} title={`Reject “${rule.name}”`}
        description="The maker sees your note and can make a new version." confirmLabel="Reject"
        variant="danger" noteRequired note={note} onNoteChange={setNote} isPending={decide.isPending}
        onConfirm={() => send(note)}
      />
    </>
  )
}

const gridTitle = (a: RuleVersion['action']) => (a.reference ? `margins over ${a.reference.code}, in points` : '% a year')

function Told({ version: v, was }: { version: RuleVersion; was?: RuleVersion | null }) {
  const { data: autobid } = useAutobidOverview()
  const rows = ruleRows(v, was, autobid?.licensed ? autobid.data?.vocabulary?.departments : undefined)
  const grid = v.action.grid
  const margin = !!v.action.reference
  const old = margin === !!was?.action.reference ? was?.action.grid : undefined
  const cells = grid ? changedCells(grid, old) : 0
  const unchanged = !!was && sameGrid(grid, old)
  return (
    <div className="space-y-3">
      {rows.length > 0 && <ChangeRows rows={rows} decided={!!v.approved_at} />}
      {grid && !unchanged && <div>
        <h4 className="text-[13px] font-semibold text-ink mb-1.5">Rate grid: {gridTitle(v.action)}{cells > 0 && ` · ${cells} ${cells === 1 ? 'price changes' : 'prices change'}`}</h4>
        <RateGridView grid={grid} was={old} margin={margin} />
      </div>}
      {was?.action.grid && !comparable(grid, old) && <div>
        <h4 className="text-[13px] font-semibold text-muted mb-1.5">Until now: {gridTitle(was.action)}</h4>
        <RateGridView grid={was.action.grid} margin={!!was.action.reference} />
      </div>}
      {grid && was && unchanged && <p className="text-[13px] text-muted">The rate grid stays as it is.</p>}
      {rows.length === 0 && (!grid || unchanged) && <p className="text-[13px] text-muted">Nothing differs from the approved version.</p>}
    </div>
  )
}

export function RuleReview({ id }: { id: string }) {
  const { data, isLoading, error: failed } = useRule(id)
  const preview = usePreview()
  const [whole, setWhole] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reading, setReading] = useState<string | null>(null)
  if (isLoading) return <p className="text-[13px] text-muted">Loading the rule…</p>
  const v = data?.current_version
  if (!data || !v) return <p className="text-[13px] text-red-700">{words(failed, 'The rule could not be loaded.')}</p>
  // The page refreshes by itself: a version that arrives while this one is being read must not take its place.
  if (reading === null) setReading(v.id)
  else if (reading !== v.id) return (
    <InlineAlert variant="warning">
      <p>A new version of this rule arrived while you were reading.</p>
      <Btn size="sm" className="mt-2" onClick={() => { setReading(v.id); setWhole(false); setError(null); preview.reset() }}>Read version {v.version_no}</Btn>
    </InlineAlert>
  )
  const waiting = data.rule.status === 'pending_approval'
  const was = data.approved_version ?? null

  return (
    <div className="space-y-3 max-w-3xl">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[13px] font-bold text-ficium">
          {!was ? 'What this rule does' : whole ? `Version ${v.version_no}, in full` : `What changes from version ${was.version_no}`}
        </h3>
        {was && <button type="button" className="text-[13px] font-semibold text-ficium hover:underline" onClick={() => setWhole(!whole)}>
          {whole ? 'Show only what changes' : 'Show the whole rule'}
        </button>}
      </div>
      {data.rule.description && <p className="text-[13px] text-muted">{data.rule.description}</p>}
      <Told version={v} was={whole ? null : was} />
      {v.rejection_note && <p className="text-[13px] text-ink">Rejected: “{v.rejection_note}”</p>}
      {was && <p className="text-[13px] text-muted">{data.rule.paused ? `This rule is paused. It stays paused after approval, until somebody resumes it.` : `Version ${was.version_no} keeps bidding until version ${v.version_no} is approved.`}</p>}
      {preview.data && <RulePreview preview={preview.data} />}
      {(error ?? preview.error) && <InlineAlert variant="error">{error ?? words(preview.error, 'Preview failed. Please retry.')}</InlineAlert>}
      <div className="flex flex-wrap items-center gap-2">
        {waiting && data.can_approve && <Decide rule={data.rule} version={v} onError={setError} />}
        <Btn size="sm" variant="ghost" icon={Eye} loading={preview.isPending}
             onClick={() => preview.mutate({ predicate: v.predicate, action: v.action })}>Try it on recent requests</Btn>
        {waiting && data.mine && <span className="text-[13px] text-muted">You sent this. Someone else must approve it.</span>}
      </div>
    </div>
  )
}
