/**
 * Test requests (Setup › Developers): the bank tries its set-up without a client. An administrator
 * makes a request that only this bank sees, colleagues or systems bid on it as on any other, and the
 * administrator answers as the client. Only where the API offers it (TEST_REQUESTS).
 */
import { useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FlaskConical } from 'lucide-react'
import { Btn, EmptyState, InlineAlert, SkeletonCard, inputCls } from '@/institution/components/primitives'
import { poll30s } from '@/shared/lib/polling'
import { portalApi } from '@/shared/lib/portalApi'
import { locale } from '@/shared/lib/market'
import { shownTier, type ClientTier } from '@/institution/client-tiers/lib/tiers'
import { INTEREST_LABELS } from '@/institution/autobid/lib/labels'
import { DataList, Sub, type Column } from '@/shared/ui/list/DataList'
import { when } from './parts'

export interface TestRequest {
  id: string; consumer_ref: string; product_label: string; amount: number; currency: string; term_months: number
  ficium_risk_tier: string | null; client_tier?: ClientTier | null; created_at: string; bid_window_closes_at: string; status: string
  bid_id: string | null; bid_status: string | null; rate: number | null; submitted_via: string | null; bid_waiting: boolean
  loan_id: string | null; deal_status: string | null; core_reference: string | null
}
interface Kit { available: boolean; products: { product_type: string; label: string }[]; requests: TestRequest[] }
type Answer = 'accept' | 'reject' | 'cancel'

const KEY = ['test-requests'] as const

const PROFILES = [
  { value: 'strong', label: 'Strong: low debt' },
  { value: 'average', label: 'Average: some debt' },
  { value: 'weak', label: 'Weak: high debt' },
]
const ANSWERS: Record<Answer, string> = { accept: 'Accept', reject: 'Reject', cancel: 'Cancel' }

/** Where a test stands, and who moves it next. */
export function standing(r: TestRequest): string {
  const offered = r.bid_status === 'submitted' || r.bid_status === 'under_review'
  if (r.core_reference) return `Booked as ${r.core_reference}`
  if (r.deal_status) return r.deal_status === 'active' ? 'Accepted, deal under way' : `Deal ${r.deal_status}`
  if (r.status === 'accepted') return 'Offer accepted'
  if (r.status === 'cancelled') return r.bid_status === 'rejected' ? 'Offer rejected' : 'Cancelled by the client'
  if (offered) return `${r.submitted_via === 'autobid' ? 'Autobid offered' : 'You offered'} ${((r.rate ?? 0) * 100).toLocaleString(locale(), { maximumFractionDigits: 3 })}%. Answer as the client`
  if (r.bid_waiting) return 'Your offer waits for approval'
  return r.status === 'bidding' ? 'Waiting for your offer' : 'Closed without an offer'
}

/** What the client can still do. */
export function answers(r: TestRequest): Answer[] {
  if (r.status !== 'bidding' && r.status !== 'closed') return []
  return r.bid_status === 'submitted' || r.bid_status === 'under_review' ? ['accept', 'reject', 'cancel'] : ['cancel']
}

const next = (r: TestRequest) => r.loan_id ? `/deals/${r.loan_id}` : r.bid_id ? `/bids/${r.bid_id}`
  : r.status === 'bidding' && !r.bid_waiting ? `/bids/new/${r.id}` : undefined

const columns: Column<TestRequest>[] = [
  { key: 'what', label: 'Request', sort: (r) => r.product_label,
    cell: (r) => <>{r.product_label}<Sub>{r.consumer_ref} · {r.currency} {Number(r.amount).toLocaleString(locale())} · {r.term_months} months · tier {shownTier(r) ?? '—'}</Sub></> },
  { key: 'state', label: 'Where it stands', sort: standing, cell: standing },
  { key: 'at', label: 'Made', sort: (r) => r.created_at, cell: (r) => <span className="whitespace-nowrap">{when(r.created_at)}</span> },
]

function useAsk<T>(send: (body: T) => Promise<unknown>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: send,
    // It is a request like any other: every list of requests, bids and deals may hold it now.
    onSuccess: () => qc.invalidateQueries(),
  })
}

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="block text-[13px] font-semibold text-ink space-y-1.5"><span className="block">{label}</span>{children}</label>
)

function NewTest({ products }: { products: Kit['products'] }) {
  const [product, setProduct] = useState(products[0]?.product_type ?? '')
  const [profile, setProfile] = useState('average')
  const [amount, setAmount] = useState('')
  const [term, setTerm] = useState('')
  const [joint, setJoint] = useState(false)
  const [interest, setInterest] = useState('at_maturity')
  const deposit = product === 'fixed_deposit'
  const make = useAsk((body: object) => portalApi.post('/test-requests', body))
  return (
    <form className="bg-white rounded-xl border border-line p-5 space-y-4" onSubmit={(e) => {
      e.preventDefault()
      make.mutate({ product_type: product, profile, amount: amount ? Number(amount) : null, term_months: term ? Number(term) : null, ...(joint && { joint }), ...(deposit && { interest_payment: interest }) })
    }}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Product">
          <select value={product} onChange={(e) => setProduct(e.target.value)} className={inputCls}>
            {products.map((p) => <option key={p.product_type} value={p.product_type}>{p.label}</option>)}
          </select>
        </Field>
        <Field label="Client">
          <select value={profile} onChange={(e) => setProfile(e.target.value)} className={inputCls}>
            {PROFILES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </Field>
        <Field label="Amount">
          <input type="number" min={1} max={1e10} step="any" value={amount} placeholder="A usual amount" onChange={(e) => setAmount(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Term in months">
          <input type="number" min={1} max={480} value={term} placeholder="A usual term" onChange={(e) => setTerm(e.target.value)} className={inputCls} />
        </Field>
        {deposit && <Field label="Interest paid">
          <select value={interest} onChange={(e) => setInterest(e.target.value)} className={inputCls}>
            {Object.entries(INTEREST_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </Field>}
      </div>
      <label className="flex items-center gap-2 text-[13.5px] text-ink"><input type="checkbox" className="w-4 h-4 accent-ficium" checked={joint} onChange={(e) => setJoint(e.target.checked)} />Two people ask together</label>
      {make.error && <InlineAlert variant="error">{make.error.message}</InlineAlert>}
      {make.isSuccess && <InlineAlert variant="success">Made. It is in Requests now, and your systems were told.</InlineAlert>}
      <Btn type="submit" loading={make.isPending} disabled={!product}>Make a test request</Btn>
    </form>
  )
}

export function TestRequests() {
  const kit = useQuery<Kit>({ queryKey: KEY, queryFn: () => portalApi.get<Kit>('/test-requests'), refetchInterval: poll30s, staleTime: 0 })
  const answer = useAsk(({ id, how }: { id: string; how: Answer }) => portalApi.post(`/test-requests/${id}/answer`, { answer: how }))
  if (kit.isLoading) return <SkeletonCard />
  if (!kit.data) return <InlineAlert variant="error">{kit.error?.message ?? 'This page could not be loaded.'}</InlineAlert>
  const { available, products, requests } = kit.data
  if (!available) return <EmptyState icon={FlaskConical} title="Not available here" description="Test requests are made in Ficium’s test environment, never among real clients." />
  if (products.length === 0) return <EmptyState icon={FlaskConical} title="No product yet" description="Your bank has no product on Ficium to test with. Ask your Ficium account manager." />
  return (
    <div className="space-y-5">
      <p className="text-[14px] text-muted max-w-3xl">
        Only your bank sees a test request. Approvals, Autobid, webhooks and deals work as for a real one. No client is told and no fee is charged.
        It counts towards your own limits and reports.
      </p>
      <NewTest products={products} />
      {answer.error && <InlineAlert variant="error">{answer.error.message}</InlineAlert>}
      <DataList id="test-requests" label="Your test requests" items={requests} rowKey={(r) => r.id} columns={columns} href={next}
        search={(r) => `${r.consumer_ref} ${r.product_label} ${standing(r)}`} searchHint="Search reference or product"
        quiet={(r) => answers(r).length === 0}
        rowActions={(r) => {
          const can = answers(r)
          return can.length > 0 && (
            <span role="group" aria-label={`Answer ${r.consumer_ref} as the client`} className="flex gap-1.5">
              {can.map((how) => (
                <Btn key={how} size="sm" variant={how === 'accept' ? 'primary' : 'secondary'}
                  disabled={answer.isPending} loading={answer.isPending && answer.variables.id === r.id && answer.variables.how === how}
                  onClick={() => answer.mutate({ id: r.id, how })}>{ANSWERS[how]}</Btn>
              ))}
            </span>
          )
        }}
        footer={requests.some((r) => answers(r).length > 0) && (
          <p className="pt-3 text-[13px] text-muted">
            The buttons answer as the client. Accept takes your offer and starts the deal, Reject takes another bank’s, Cancel ends the request.
          </p>
        )}
        empty={<EmptyState icon={FlaskConical} title="No test yet" description="Make one above, then bid on it as you would for a client." />} />
    </div>
  )
}
