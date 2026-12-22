/**
 * ReferenceRatesPanel — the bank's reference rates (KEY_RATE, PLR, a savings base rate…).
 *
 * Autobid rules can price as "reference + margin". One approved change here reprices every
 * rule that uses that reference, so a change goes through four-eyes (db/108) unless the bank
 * switched that off in Setup › Controls. Before it is sent, the API lists every live rule the
 * new value would push outside this bank's product limits; the checker sees the same list.
 *
 * Admins ask for changes (the API refuses anyone else, and the form shows why); everyone with
 * the Products page can read them and their history.
 */
import { locale } from '@/shared/lib/market'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { History, Landmark, Pencil, Plus } from 'lucide-react'
import { portalApi, PortalApiError } from '@/shared/lib/portalApi'
import {
  Btn, DataRow, DataTable, EmptyState, FormField, InlineAlert, Modal, StatusBadge, Td, inputCls,
} from '@/institution/components/primitives'

interface ReferenceRate {
  code: string; label: string; rate_pct: number | string; is_active: boolean
  effective_from: string; rules_using: number
}
interface HistoryRow { code: string; label: string; rate_pct: number | string; is_active: boolean; effective_from: string }
interface Submitted { pending: boolean; status: 'executed' | 'pending_approval'; action_id: string; impact: string[] }

const QK = ['reference-rates'] as const
const CODE_RE = /^[A-Z][A-Z0-9_]{1,23}$/
const SUGGESTED = [
  { code: 'KEY_RATE', label: 'Bank of Mauritius Key Rate' },
  { code: 'PLR', label: 'Prime lending rate' },
  { code: 'SAVINGS_BASE', label: 'Savings base rate' },
]

const pct = (v: number | string) => `${Number(v)}%`
const when = (s: string) => new Date(s).toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' })

function EditModal({ existing, taken, onClose }: { existing: ReferenceRate | null; taken: string[]; onClose: () => void }) {
  const qc = useQueryClient()
  const [code, setCode]   = useState(existing?.code ?? '')
  const [label, setLabel] = useState(existing?.label ?? '')
  const [rate, setRate]   = useState(existing ? String(Number(existing.rate_pct)) : '')
  const [active, setActive] = useState(existing?.is_active ?? true)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<Submitted | null>(null)

  const save = useMutation({
    mutationFn: () => portalApi.put<Submitted>(`/institution/reference-rates/${code}`,
      { label: label.trim(), rate_pct: Number(rate), is_active: active }),
    onSuccess: async (r) => { setResult(r); await qc.invalidateQueries({ queryKey: QK }) },
    onError: (e) => setError(e instanceof PortalApiError ? e.message : 'Could not send the change. Please retry.'),
  })

  const submit = () => {
    setError(null)
    if (!CODE_RE.test(code)) return setError('Code: capitals, digits and _, 2 to 24 characters (e.g. KEY_RATE).')
    if (!existing && taken.includes(code)) return setError(`${code} already exists. Edit it instead.`)
    if (label.trim().length < 2) return setError('Give the rate a name.')
    const n = Number(rate)
    if (rate.trim() === '' || !(n >= 0 && n <= 100)) return setError('Enter a rate from 0 to 100%.')
    save.mutate()
  }

  return (
    <Modal open onClose={onClose} title={existing ? `Change ${existing.code}` : 'Add a reference rate'}>
      {result ? (
        <div className="space-y-4">
          <InlineAlert variant={result.impact.length ? 'warning' : 'success'}>
            {result.status === 'executed' ? 'Applied.' : 'Sent for approval. A second person must approve it before it applies.'}
            {result.impact.length > 0 && (
              <>
                {' '}These rules would go outside your product limits, so their bids would be refused:
                <ul className="list-disc ml-5 mt-1">{result.impact.map((x) => <li key={x}>{x}</li>)}</ul>
              </>
            )}
          </InlineAlert>
          <div className="flex justify-end"><Btn onClick={onClose}>Done</Btn></div>
        </div>
      ) : (
        <div className="space-y-4">
          {error && <InlineAlert variant="error">{error}</InlineAlert>}
          {!existing && (
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED.filter((s) => !taken.includes(s.code)).map((s) => (
                <button key={s.code} type="button" onClick={() => { setCode(s.code); setLabel(s.label) }}
                        className="px-2.5 py-1 rounded-full text-[12px] border border-line hover:border-ficium/40">
                  {s.label}
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Code" required hint="Used in autobid rules, e.g. KEY_RATE + 1.75">
              <input className={inputCls} aria-label="Code" value={code} disabled={!!existing} maxLength={24}
                     onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''))} />
            </FormField>
            <FormField label="Rate (% a year)" required>
              <input type="number" step="0.0001" min={0} max={100} className={inputCls} aria-label="Rate"
                     value={rate} onChange={(e) => setRate(e.target.value)} />
            </FormField>
            <div className="sm:col-span-2">
              <FormField label="Name" required>
                <input className={inputCls} aria-label="Name" maxLength={80} value={label}
                       onChange={(e) => setLabel(e.target.value)} />
              </FormField>
            </div>
          </div>
          {existing && (
            <label className="flex items-center gap-2 text-[13px]">
              <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
              In use. Switching it off stops every rule priced from it until it is back on.
            </label>
          )}
          {existing && existing.rules_using > 0 && (
            <InlineAlert variant="info">
              {existing.rules_using} autobid rule{existing.rules_using === 1 ? '' : 's'} price{existing.rules_using === 1 ? 's' : ''} from {existing.code}.
              Their bids move with it as soon as the change is approved.
            </InlineAlert>
          )}
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
            <Btn onClick={submit} loading={save.isPending}>Send for approval</Btn>
          </div>
        </div>
      )}
    </Modal>
  )
}

function HistoryModal({ code, onClose }: { code: string; onClose: () => void }) {
  const { data, isLoading } = useQuery<HistoryRow[]>({
    queryKey: ['reference-rates', code, 'history'],
    queryFn: () => portalApi.get<HistoryRow[]>(`/institution/reference-rates/${code}/history`),
  })
  return (
    <Modal open onClose={onClose} title={`${code}: history`}>
      {isLoading ? <p className="text-[13px] text-muted">Loading…</p> : !data?.length ? (
        <p className="text-[13px] text-muted">No changes yet.</p>
      ) : (
        <DataTable headers={['From', 'Rate', 'Status']}>
          {data.map((h, i) => (
            <DataRow key={i}>
              <Td>{when(h.effective_from)}</Td>
              <Td className="font-bold tabular-nums">{pct(h.rate_pct)}</Td>
              <Td><StatusBadge status={h.is_active ? 'active' : 'inactive'} label={h.is_active ? 'In use' : 'Off'} /></Td>
            </DataRow>
          ))}
        </DataTable>
      )}
    </Modal>
  )
}

export function ReferenceRatesPanel() {
  const { data = [], isLoading, isError } = useQuery<ReferenceRate[]>({
    queryKey: QK, queryFn: () => portalApi.get<ReferenceRate[]>('/institution/reference-rates'), staleTime: 60_000,
  })
  const [editing, setEditing] = useState<ReferenceRate | 'new' | null>(null)
  const [history, setHistory] = useState<string | null>(null)

  return (
    <section aria-label="Reference rates" className="bg-white rounded-xl border border-ink/[0.07] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <h2 className="text-[15px] font-bold text-ink flex items-center gap-2">
            <Landmark className="w-4 h-4 text-ficium" /> Reference rates
          </h2>
          <p className="text-[12px] text-muted mt-0.5">
            Autobid rules can price as reference + margin. Change a rate once here and every rule on it moves.
          </p>
        </div>
        <Btn size="sm" icon={Plus} onClick={() => setEditing('new')}>Add rate</Btn>
      </div>
      {isError ? (
        <InlineAlert variant="error">Reference rates could not be loaded. Please retry shortly.</InlineAlert>
      ) : isLoading ? <p className="text-[13px] text-muted">Loading…</p> : !data.length ? (
        <EmptyState icon={Landmark} title="No reference rates yet"
                    description="Add the rates you price from, for example the Key Rate or your prime lending rate." />
      ) : (
        <DataTable headers={['Rate', 'Now', 'Since', 'Rules on it', '']}>
          {data.map((r) => (
            <DataRow key={r.code}>
              <Td>
                <div className="font-semibold text-ink">{r.label}</div>
                <code className="text-[11px] text-muted">{r.code}</code>
              </Td>
              <Td className="font-bold tabular-nums">
                {pct(r.rate_pct)}{!r.is_active && <span className="ml-2"><StatusBadge status="inactive" label="Off" size="xs" /></span>}
              </Td>
              <Td className="text-[12px] text-muted">{when(r.effective_from)}</Td>
              <Td>{r.rules_using}</Td>
              <Td className="text-right whitespace-nowrap">
                <button type="button" aria-label={`History of ${r.code}`} className="p-1.5 text-muted hover:text-ink"
                        onClick={() => setHistory(r.code)}><History className="w-4 h-4" /></button>
                <button type="button" aria-label={`Change ${r.code}`} className="p-1.5 text-muted hover:text-ink"
                        onClick={() => setEditing(r)}><Pencil className="w-4 h-4" /></button>
              </Td>
            </DataRow>
          ))}
        </DataTable>
      )}
      {editing && (
        <EditModal existing={editing === 'new' ? null : editing} taken={data.map((r) => r.code)}
                   onClose={() => setEditing(null)} />
      )}
      {history && <HistoryModal code={history} onClose={() => setHistory(null)} />}
    </section>
  )
}
