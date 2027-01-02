/**
 * RuleBuilder — create a rule, or a new version of one. A rule is:
 *   which requests (products + conditions, all must be true),
 *   the bid it makes: one rate, a rate per client tier, or a full rate grid (tier × amount
 *   band × term band), each either a fixed rate or a margin over one of the bank's
 *   reference rates; plus amount, term, validity, fees and late charges,
 *   its own daily limits.
 * "Start from a starter grid" fills the grid from the bank's own product limits.
 * "Preview" runs it against the requests this bank saw in the last 30 days.
 * Saving makes a draft; it does nothing until someone submits it and a second
 * person approves it.
 */
import { currency } from '@/shared/lib/market'
import { useMemo, useState } from 'react'
import { Plus, Trash2, Eye, Save, Wand2 } from 'lucide-react'
import { FeeEditor } from '@/institution/components/FeeEditor'
import { toFees, toRows, type FeeRow } from '@/institution/lib/fees'
import { Btn, FormField, InlineAlert, Modal, inputCls } from '@/institution/components/primitives'
import { PortalApiError } from '@/shared/lib/portalApi'
import { useAutobidOverview, useCreateRule, useNewVersion, usePreview, useReferenceRateCodes, useRuleTemplate } from '../hooks/useAutobid'
import { Amount, Chips } from '@/institution/client-tiers/components/Conditions'
import { FIELD_LABELS, INTEREST_LABELS, OP_LABELS, TIER_OP_LABELS, productLabel } from '../lib/labels'
import { RulePreview } from './RulePreview'
import { RateGridEditor, emptyGrid, fromGrid, toGrid, type GridDraft } from './RateGridEditor'

type PricingMode = 'single' | 'tier' | 'grid'
const PRICING_MODES: { key: PricingMode; label: string }[] = [
  { key: 'single', label: 'One rate' },
  { key: 'tier',   label: 'Rate by client tier' },
  { key: 'grid',   label: 'Rate grid' },
]
import type { Leaf, Op, Predicate, PreviewResult, RuleAction, RuleDetail, RuleGuardrails, Vocabulary } from '../types'

interface Cond { field: string; op: Op; value: string; value2: string; values: string[] }

/** Fields with a short list of answers to tick, so no operator to choose. */
const listed = (field: string) => field === 'department' || field === 'interest_payment'

const emptyCond = (): Cond => ({ field: 'risk_tier', op: 'lte', value: 'B', value2: '', values: [] })

function toLeaf(c: Cond, kind: string): Leaf | null {
  if (c.op === 'in') {
    const vals = kind === 'num' ? c.values.map(Number) : c.values
    return vals.length ? { field: c.field, op: 'in', value: vals } : null
  }
  if (c.op === 'between') {
    const lo = Number(c.value), hi = Number(c.value2)
    return Number.isFinite(lo) && Number.isFinite(hi) && c.value !== '' && c.value2 !== ''
      ? { field: c.field, op: 'between', value: [lo, hi] } : null
  }
  if (c.value === '') return null
  const value = kind === 'num' ? Number(c.value) : kind === 'bool' ? c.value === 'true' : c.value
  if (kind === 'num' && !Number.isFinite(value as number)) return null
  return { field: c.field, op: c.op, value }
}

function fromLeaf(l: Leaf): Cond {
  const v = l.value
  if (l.op === 'in') return { field: l.field, op: 'in', value: '', value2: '', values: (v as unknown[]).map(String) }
  if (l.op === 'between') {
    const [lo, hi] = v as number[]
    return { field: l.field, op: 'between', value: String(lo), value2: String(hi), values: [] }
  }
  return { field: l.field, op: l.op, value: String(v), value2: '', values: [] }
}

/** Split a stored predicate back into products + flat conditions (the shape this builder writes). */
function parse(p: Predicate | undefined): { products: string[]; conds: Cond[] } {
  if (!p) return { products: [], conds: [] }
  const leaves: Leaf[] = 'all' in p ? (p.all.filter((x) => 'field' in x) as Leaf[]) : 'field' in p ? [p] : []
  const prod = leaves.find((l) => l.field === 'product')
  const products = prod ? (prod.op === 'in' ? (prod.value as string[]) : [prod.value as string]) : []
  return { products, conds: leaves.filter((l) => l.field !== 'product').map(fromLeaf) }
}

export function RuleBuilder({
  vocabulary, existing, onClose, initialProducts,
}: {
  vocabulary: Vocabulary
  existing?: RuleDetail | null
  onClose: () => void
  /** Products ticked for a new rule (from a product's card on the Products page). */
  initialProducts?: string[]
}) {
  const v = existing?.current_version
  const initial = useMemo(() => parse(v?.predicate), [v])
  const [name, setName]         = useState(existing?.rule.name ?? '')
  const [description, setDesc]  = useState(existing?.rule.description ?? '')
  const [priority, setPriority] = useState(String(existing?.rule.priority ?? 100))
  const [products, setProducts] = useState<string[]>(
    existing ? initial.products : (initialProducts ?? []).filter((p) => vocabulary.products.includes(p)))
  const [conds, setConds]       = useState<Cond[]>(initial.conds.length || existing ? initial.conds : [emptyCond()])
  const [rate, setRate]         = useState(v?.action.rate_pct == null ? '' : String(v.action.rate_pct))
  const [mode, setMode]         = useState<PricingMode>(
    v?.action.grid ? 'grid' : Object.keys(v?.action.rate_by_tier ?? {}).length ? 'tier' : 'single')
  const [grid, setGrid]         = useState<GridDraft>(
    v?.action.grid ? fromGrid(v.action.grid) : emptyGrid(vocabulary.risk_tiers))
  const [refCode, setRefCode]   = useState(v?.action.reference?.code ?? '')
  const [tierRates, setTierRates] = useState<Record<string, string>>(
    Object.fromEntries(Object.entries(v?.action.rate_by_tier ?? {}).map(([k, x]) => [k, String(x)])))
  const [byInterest, setByInterest] = useState(!!v?.action.interest_adjust)
  const [interest, setInterest] = useState<Record<string, string>>(
    Object.fromEntries(Object.entries(v?.action.interest_adjust ?? {}).map(([k, x]) => [k, String(x)])))
  const [rateType, setRateType] = useState<RuleAction['rate_type']>(v?.action.rate_type ?? 'fixed')
  const [amountMode, setAmountMode] = useState<RuleAction['amount']['mode']>(v?.action.amount.mode ?? 'requested')
  const [amountVal, setAmountVal]   = useState(String(v?.action.amount.value ?? ''))
  const [termMode, setTermMode] = useState<RuleAction['term']['mode']>(v?.action.term.mode ?? 'requested')
  const [termVal, setTermVal]   = useState(String(v?.action.term.value ?? ''))
  const [validDays, setValidDays] = useState(String(v?.action.rate_valid_days ?? 14))
  const [conditionsText, setConditionsText] = useState(v?.action.conditions ?? '')
  const [fees, setFees]         = useState<FeeRow[]>(() => toRows(v?.action.fees))
  const [late, setLate]         = useState(v?.action.late_charges ?? '')
  const [maxBids, setMaxBids]   = useState(String(v?.guardrails.max_bids_per_day ?? 20))
  const [maxAmount, setMaxAmount] = useState(String(v?.guardrails.max_amount_per_day ?? 10_000_000))
  const [expires, setExpires]   = useState(v?.guardrails.expires_at?.slice(0, 10) ?? '')
  const [error, setError]       = useState<string | null>(null)
  const [preview, setPreview]   = useState<PreviewResult | null>(null)

  const create = useCreateRule()
  const version = useNewVersion(existing?.rule.id ?? '')
  const previewM = usePreview()
  const template = useRuleTemplate()
  const { data: refRates } = useReferenceRateCodes()
  const { data: overview } = useAutobidOverview()
  const market = overview?.licensed ? overview.data.market : undefined
  const activeRefs = (refRates ?? []).filter((r) => r.is_active || r.code === refCode)
  const margin = refCode !== ''
  const rateOk = (n: number) => (margin ? n >= -50 && n <= 50 : n > 0 && n <= 100)
  const payments = vocabulary.interest_payments ?? []
  // Only these clients are asked when they want their interest, so a rule for others too could never bid by it.
  const asksInterest = payments.length > 0 && products.length > 0 && products.every((p) => vocabulary.interest_products?.includes(p))
  const rateRule = margin ? 'a margin from −50 to +50 points' : 'a rate above 0 and at most 100%'

  const loadTemplate = async () => {
    setError(null)
    const product = products[0]
    if (!product) return
    try {
      const t = await template.mutateAsync(product)
      if (t.action.grid) setGrid(fromGrid(t.action.grid))
      setMode('grid'); setRefCode(''); setRate('')
      setAmountMode(t.action.amount.mode); setTermMode(t.action.term.mode)
      setValidDays(String(t.action.rate_valid_days))
      setMaxBids(String(t.guardrails.max_bids_per_day)); setMaxAmount(String(t.guardrails.max_amount_per_day))
      if (!name.trim()) setName(t.name)
      if (!description.trim()) setDesc(t.description)
    } catch (e) {
      setError(e instanceof PortalApiError ? e.message : 'The starter grid could not be loaded. Please retry.')
    }
  }
  const tierLabel = (t: string) => (vocabulary.tier_names?.[t] ? `${t}, ${vocabulary.tier_names[t]}` : t)
  const kindOf = (f: string) => vocabulary.fields.find((x) => x.field === f)?.kind ?? 'str'
  const fieldChoices = vocabulary.fields.filter((f) => f.field !== 'product')

  const build = (): { predicate: Predicate; action: RuleAction; guardrails: RuleGuardrails } | string => {
    if (!products.length) return 'Choose at least one product.'
    const leaves: Leaf[] = [products.length === 1
      ? { field: 'product', op: 'eq', value: products[0] }
      : { field: 'product', op: 'in', value: products }]
    for (const c of conds) {
      const leaf = toLeaf(c, kindOf(c.field))
      if (!leaf) return `Complete the condition on ${FIELD_LABELS[c.field] ?? c.field}, or remove it.`
      leaves.push(leaf)
    }
    const pricing: Pick<RuleAction, 'rate_pct' | 'rate_by_tier' | 'grid' | 'reference'> =
      margin ? { reference: { code: refCode } } : {}
    if (mode === 'grid') {
      const g = toGrid(grid, margin)
      if (typeof g === 'string') return g
      pricing.grid = g
    } else {
      const rateNum = Number(rate)
      if (rate.trim() === '' || !rateOk(rateNum)) return `Enter ${rateRule}.`
      pricing.rate_pct = rateNum
      if (mode === 'tier') {
        const byTier: Record<string, number> = {}
        for (const [t, x] of Object.entries(tierRates)) {
          if (x.trim() === '') continue
          const n = Number(x)
          if (!rateOk(n)) return `Tier ${t}: enter ${rateRule}.`
          byTier[t] = n
        }
        if (Object.keys(byTier).length) pricing.rate_by_tier = byTier
      }
    }
    const moves: Record<string, number> = {}
    if (asksInterest && byInterest) {
      for (const k of payments) {
        const x = (interest[k] ?? '').trim()
        if (x === '') continue
        const n = Number(x)
        if (!(n >= -50 && n <= 50)) return `Interest paid ${INTEREST_LABELS[k]?.toLowerCase()}: enter points from −50 to +50.`
        moves[k] = n
      }
      if (!Object.keys(moves).length) return 'Fill in at least one way to pay interest, or switch that off.'
    }
    const charged = toFees(fees)
    if (!charged) return 'Give every fee a name and a value, or remove it.'
    const action: RuleAction = {
      ...pricing, ...(Object.keys(moves).length && { interest_adjust: moves }), rate_type: rateType,
      amount: amountMode === 'requested' || amountMode === 'qualified' ? { mode: amountMode } : { mode: amountMode, value: Number(amountVal) },
      term: termMode === 'requested' ? { mode: 'requested' } : { mode: 'fixed', value: Number(termVal) },
      rate_valid_days: Number(validDays),
      ...(conditionsText.trim() ? { conditions: conditionsText.trim() } : {}),
      fees: charged,
      ...(late.trim() ? { late_charges: late.trim() } : {}),
    }
    const guardrails: RuleGuardrails = {
      max_bids_per_day: Number(maxBids), max_amount_per_day: Number(maxAmount),
      ...(expires ? { expires_at: expires } : {}),
    }
    const predicate: Predicate = leaves.length === 1 ? leaves[0]! : { all: leaves }
    return { predicate, action, guardrails }
  }

  const runPreview = async () => {
    setError(null)
    const b = build()
    if (typeof b === 'string') return setError(b)
    try { setPreview(await previewM.mutateAsync({ predicate: b.predicate, action: b.action })) }
    catch (e) { setError(e instanceof PortalApiError ? e.message : 'Preview failed. Please retry.') }
  }

  const save = async () => {
    setError(null)
    const b = build()
    if (typeof b === 'string') return setError(b)
    if (!existing && !name.trim()) return setError('Give the rule a name.')
    try {
      if (existing) await version.mutateAsync(b)
      else await create.mutateAsync({ name: name.trim(), description: description.trim() || null,
                                      priority: Number(priority) || 100, ...b })
      onClose()
    } catch (e) {
      setError(e instanceof PortalApiError ? e.message : 'The rule could not be saved. Please retry.')
    }
  }

  const setCond = (i: number, patch: Partial<Cond>) =>
    setConds((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)))

  return (
    <Modal open onClose={onClose} title={existing ? `New version of “${existing.rule.name}”` : 'New autobid rule'}
           width="max-w-4xl">
      <div className="space-y-5">
        {error && <InlineAlert variant="error">{error}</InlineAlert>}

        {!existing && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <FormField label="Name" required>
                <input className={inputCls} aria-label="Rule name" maxLength={120} value={name}
                       onChange={(e) => setName(e.target.value)} placeholder="e.g. Salaried, tier A–B personal loans" />
              </FormField>
            </div>
            <FormField label="Priority" hint="Lower runs first when two rules match.">
              <input type="number" min={1} max={10000} className={inputCls} aria-label="Priority" value={priority}
                     onChange={(e) => setPriority(e.target.value)} />
            </FormField>
            <div className="sm:col-span-3">
              <FormField label="Description">
                <input className={inputCls} aria-label="Description" maxLength={1000} value={description}
                       onChange={(e) => setDesc(e.target.value)} />
              </FormField>
            </div>
          </div>
        )}

        <section aria-label="Which requests">
          <h3 className="text-[13px] font-bold text-ink mb-2">Which requests</h3>
          <FormField label="Products" required>
            <div className="flex flex-wrap gap-1.5">
              {vocabulary.products.map((p) => {
                const on = products.includes(p)
                return (
                  <button key={p} type="button" aria-pressed={on}
                          onClick={() => setProducts((ps) => (on ? ps.filter((x) => x !== p) : [...ps, p]))}
                          className={`px-2.5 py-1 rounded-full text-[13px] border ${on
                            ? 'bg-ficium text-white border-ficium' : 'bg-white text-ink border-line hover:border-ficium/40'}`}>
                    {productLabel(p)}
                  </button>
                )
              })}
            </div>
          </FormField>

          <div className="mt-3 space-y-2">
            <p className="text-[13px] text-muted">All conditions must be true. A request that doesn’t carry a fact never matches a condition on it.</p>
            {conds.map((c, i) => {
              const f = fieldChoices.find((x) => x.field === c.field) ?? fieldChoices[0]
              if (!f) return null
              const kind = f.kind
              return (
                <div key={i} className="flex flex-wrap items-center gap-2 bg-cream rounded-lg p-2">
                  <select className={`${inputCls} w-auto`} aria-label="Field" value={c.field}
                          onChange={(e) => {
                            const nf = fieldChoices.find((x) => x.field === e.target.value)!
                            setCond(i, { field: nf.field, op: listed(nf.field) ? 'in' : nf.field === 'net_worth' ? 'gte' : nf.ops[0], value: '', value2: '', values: [] })
                          }}>
                    {fieldChoices.map((x) => <option key={x.field} value={x.field}>{FIELD_LABELS[x.field] ?? x.field}</option>)}
                  </select>
                  {!listed(c.field) && <select className={`${inputCls} w-auto`} aria-label="Operator" value={c.op}
                          onChange={(e) => setCond(i, { op: e.target.value as Op, values: [] })}>
                    {f.ops.map((o) => (
                      <option key={o} value={o}>{(kind === 'tier' && TIER_OP_LABELS[o]) || OP_LABELS[o]}</option>
                    ))}
                  </select>}
                  {kind === 'tier' && c.op !== 'in' && (
                    <select className={`${inputCls} w-auto`} aria-label="Value" value={c.value}
                            onChange={(e) => setCond(i, { value: e.target.value })}>
                      <option value="">—</option>
                      {vocabulary.risk_tiers.map((t) => <option key={t} value={t}>{tierLabel(t)}</option>)}
                    </select>
                  )}
                  {kind === 'bool' && (
                    <select className={`${inputCls} w-auto`} aria-label="Value" value={c.value}
                            onChange={(e) => setCond(i, { value: e.target.value })}>
                      <option value="">—</option><option value="true">Yes</option><option value="false">No</option>
                    </select>
                  )}
                  {c.field === 'department' && <Chips all={Object.keys(vocabulary.departments ?? {})} on={c.op === 'in' ? c.values : [c.value]} label="Departments" name={(k) => vocabulary.departments?.[k] ?? k}
                    onChange={(values) => setCond(i, { op: 'in', value: '', values })} />}
                  {c.field === 'interest_payment' && <Chips all={payments} on={c.op === 'in' ? c.values : [c.value]} label="Interest paid" name={(k) => INTEREST_LABELS[k] ?? k}
                    onChange={(values) => setCond(i, { op: 'in', value: '', values })} />}
                  {c.field === 'net_worth' && <Amount label="Value" value={c.value} choices={vocabulary.net_worth_limits ?? []} onChange={(value) => setCond(i, { value })} />}
                  {(kind === 'num' || kind === 'str') && c.op !== 'in' && !listed(c.field) && c.field !== 'net_worth' && (
                    <input className={`${inputCls} w-36`} aria-label="Value" value={c.value}
                           inputMode={kind === 'num' ? 'decimal' : undefined}
                           onChange={(e) => setCond(i, { value: e.target.value })} />
                  )}
                  {c.op === 'between' && (
                    <>
                      <span className="text-[13px] text-muted">and</span>
                      {c.field === 'net_worth' ? <Amount label="Upper value" value={c.value2} choices={vocabulary.net_worth_limits ?? []} onChange={(value2) => setCond(i, { value2 })} />
                        : <input className={`${inputCls} w-36`} aria-label="Upper value" inputMode="decimal" value={c.value2}
                                 onChange={(e) => setCond(i, { value2: e.target.value })} />}
                    </>
                  )}
                  {c.op === 'in' && !listed(c.field) && (
                    <input className={`${inputCls} flex-1 min-w-[12rem]`} aria-label="Values, comma separated"
                           placeholder={kind === 'tier' ? 'A, B' : 'comma separated'}
                           value={c.values.join(', ')}
                           onChange={(e) => setCond(i, {
                             values: e.target.value.split(',').map((x) => x.trim()).filter(Boolean)
                               .map((x) => (kind === 'tier' ? x.toUpperCase() : x)),
                           })} />
                  )}
                  <button type="button" aria-label="Remove condition" className="ml-auto p-1.5 text-muted hover:text-red-500"
                          onClick={() => setConds((cs) => cs.filter((_, j) => j !== i))}>
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )
            })}
            <Btn variant="ghost" size="sm" icon={Plus} onClick={() => setConds((cs) => [...cs, emptyCond()])}>
              Add condition
            </Btn>
          </div>
        </section>

        <section aria-label="The bid">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <h3 className="text-[13px] font-bold text-ink">The bid</h3>
            {!existing && products.length === 1 && (
              <Btn variant="ghost" size="sm" icon={Wand2} onClick={loadTemplate} loading={template.isPending}>
                Start from a starter grid
              </Btn>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="How it prices">
              <div role="group" aria-label="How it prices" className="inline-flex rounded-full border border-line overflow-hidden">
                {PRICING_MODES.map((m) => (
                  <button key={m.key} type="button" aria-pressed={mode === m.key} onClick={() => setMode(m.key)}
                          className={`px-3 py-1.5 text-[13px] ${mode === m.key ? 'bg-ficium text-white' : 'bg-white text-ink'}`}>
                    {m.label}
                  </button>
                ))}
              </div>
            </FormField>
            <FormField label="Rates are"
                       hint={margin ? 'Each value is a margin over the current reference rate; when the reference moves, the bid moves with it.'
                                    : activeRefs.length ? undefined : 'Add a reference rate in Setup › Products and pricing to price as reference + margin.'}>
              <select className={inputCls} aria-label="Rates are" value={refCode} onChange={(e) => setRefCode(e.target.value)}>
                <option value="">Fixed rates (% a year)</option>
                {activeRefs.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.label} ({r.code}, now {Number(r.rate_pct)}%) + margin
                  </option>
                ))}
              </select>
            </FormField>
          </div>
          {mode === 'grid' ? (
            <div className="mt-3">
              <RateGridEditor value={grid} onChange={setGrid} tiers={vocabulary.risk_tiers} names={vocabulary.tier_names} margin={margin} />
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <FormField label={margin ? `Margin over ${refCode} (points)` : 'Rate (% a year)'} required>
                <input type="number" step="0.01" min={margin ? -50 : 0} max={margin ? 50 : 100} className={inputCls}
                       aria-label="Rate" value={rate} onChange={(e) => setRate(e.target.value)} />
              </FormField>
            </div>
          )}
          {mode === 'tier' && (
            <div className="mt-3">
              <FormField label={margin ? 'Margin by client tier' : 'Rate by client tier'}
                         hint="Overrides the value above for that tier. Leave empty to use it.">
                <div className="flex flex-wrap gap-2">
                  {vocabulary.risk_tiers.map((t) => (
                    <label key={t} className="flex items-center gap-1 text-[13px] text-muted">
                      {tierLabel(t)}
                      <input type="number" step="0.01" className={`${inputCls} w-20`} aria-label={`Rate for tier ${t}`}
                             value={tierRates[t] ?? ''} onChange={(e) => setTierRates((r) => ({ ...r, [t]: e.target.value }))} />
                    </label>
                  ))}
                </div>
              </FormField>
            </div>
          )}
          {asksInterest && (
            <fieldset className="mt-3 rounded-lg border border-line p-3">
              <legend className="sr-only">Rate by when interest is paid</legend>
              <label className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                <input type="checkbox" className="w-4 h-4 accent-ficium" checked={byInterest} onChange={(e) => {
                  setByInterest(e.target.checked)
                  if (e.target.checked && !Object.keys(interest).length) setInterest(Object.fromEntries(payments.map((k) => [k, '0'])))
                }} />
                Another rate for each way interest is paid
              </label>
              {byInterest && <>
                <p className="text-[13px] text-muted mt-1.5">Points to add to the rate above, or take off: −0.4 turns 4% into 3.6%. Leave one empty to make no bid.</p>
                <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {payments.map((k) => (
                    <label key={k} className="text-[13px] text-muted space-y-1"><span className="block">{INTEREST_LABELS[k] ?? k}</span>
                      <input type="number" step="0.01" min={-50} max={50} placeholder="No bid" className={inputCls} aria-label={`Interest paid ${INTEREST_LABELS[k]?.toLowerCase() ?? k}`}
                             value={interest[k] ?? ''} onChange={(e) => setInterest((m) => ({ ...m, [k]: e.target.value }))} />
                    </label>
                  ))}
                </div>
              </>}
            </fieldset>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">
            <FormField label="Rate type">
              <select className={inputCls} aria-label="Rate type" value={rateType}
                      onChange={(e) => setRateType(e.target.value as RuleAction['rate_type'])}>
                <option value="fixed">Fixed</option><option value="variable">Variable</option>
              </select>
            </FormField>
            <FormField label="Offer valid for (days)">
              <input type="number" min={1} max={90} className={inputCls} aria-label="Offer valid days"
                     value={validDays} onChange={(e) => setValidDays(e.target.value)} />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">
            <FormField label="Amount">
              <div className="flex gap-2">
                <select className={`${inputCls} w-auto`} aria-label="Amount mode" value={amountMode}
                        onChange={(e) => setAmountMode(e.target.value as RuleAction['amount']['mode'])}>
                  <option value="requested">What was requested</option>
                  <option value="qualified">The most the client qualifies for</option>
                  <option value="pct_of_requested">% of requested</option>
                  <option value="fixed">Fixed amount (capped at requested)</option>
                </select>
                {amountMode !== 'requested' && amountMode !== 'qualified' && (
                  <input type="number" className={`${inputCls} w-32`} aria-label="Amount value" value={amountVal}
                         onChange={(e) => setAmountVal(e.target.value)} />
                )}
              </div>
              {amountMode === 'qualified' && (
                <p className="mt-1.5 text-[13px] text-muted">
                  Never more than they asked. Uses your limits in Products and pricing and the income on the client’s
                  Ficium profile. If the income isn’t known, there is no bid. The client reads why the offer is lower.
                </p>
              )}
            </FormField>
            <FormField label="Term">
              <div className="flex gap-2">
                <select className={`${inputCls} w-auto`} aria-label="Term mode" value={termMode}
                        onChange={(e) => setTermMode(e.target.value as RuleAction['term']['mode'])}>
                  <option value="requested">What was requested</option>
                  <option value="fixed">Fixed (months)</option>
                </select>
                {termMode === 'fixed' && (
                  <input type="number" min={1} max={480} className={`${inputCls} w-24`} aria-label="Term months"
                         value={termVal} onChange={(e) => setTermVal(e.target.value)} />
                )}
              </div>
            </FormField>
          </div>
          <fieldset className="mt-4">
            <legend className="text-[13px] font-semibold text-ink mb-1">Fees</legend>
            <p className="text-[13px] text-muted mb-2">State every fee. The client sees them, and they count in the yearly cost.</p>
            <FeeEditor fees={fees} onChange={setFees} currency={currency()} />
          </fieldset>
          <div className="mt-3">
            <FormField label={market?.late_charges_required ? 'What late payment costs (loans need this in your country)' : 'What late payment costs (optional)'}>
              <input className={inputCls} maxLength={500} aria-label="What late payment costs" placeholder="2% a year on the late amount"
                     value={late} onChange={(e) => setLate(e.target.value)} />
            </FormField>
          </div>
          <div className="mt-3">
            <FormField label="Conditions shown to the client (optional)">
              <textarea rows={2} maxLength={1000} className={inputCls} aria-label="Conditions"
                        value={conditionsText} onChange={(e) => setConditionsText(e.target.value)} />
            </FormField>
          </div>
        </section>

        <section aria-label="Limits">
          <h3 className="text-[13px] font-bold text-ink mb-2">This rule’s daily limits</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Bids a day" required>
              <input type="number" min={1} max={10000} className={inputCls} aria-label="Max bids per day"
                     value={maxBids} onChange={(e) => setMaxBids(e.target.value)} />
            </FormField>
            <FormField label={`Amount a day (${currency()})`} required>
              <input type="number" min={1} className={inputCls} aria-label="Max amount per day"
                     value={maxAmount} onChange={(e) => setMaxAmount(e.target.value)} />
            </FormField>
            <FormField label="Stops on (optional)">
              <input type="date" className={inputCls} aria-label="Expires on" value={expires}
                     onChange={(e) => setExpires(e.target.value)} />
            </FormField>
          </div>
        </section>

        {preview && (
          <RulePreview preview={preview} />
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <Btn variant="secondary" icon={Eye} onClick={runPreview} loading={previewM.isPending}>Preview on recent requests</Btn>
          <div className="flex gap-2">
            <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
            <Btn icon={Save} onClick={save} loading={create.isPending || version.isPending}>Save as draft</Btn>
          </div>
        </div>
      </div>
    </Modal>
  )
}
