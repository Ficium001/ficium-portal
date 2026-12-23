/** Who the client is: after they accept, or earlier the items Ficium allows and the client agreed to share. */
import { useQuery } from '@tanstack/react-query'
import { portalApi } from '@/shared/lib/portalApi'
import { useDisclosedIdentity } from '@/shared/hooks/useDisclosedIdentity'
import { market } from '@/shared/lib/market'
import { dateTime, type BidDetail } from '../lib/bids'

interface Person { full_name?: string | null; date_of_birth?: string | null; email?: string | null; phone?: string | null; address?: string | null; document_number?: string | null }

export function ClientIdentity({ bid }: { bid: BidDetail }) {
  const won = bid.status === 'accepted'
  const reveal = useQuery<Person & { revealed_at: string }>({
    queryKey: ['bid-reveal', bid.id], queryFn: () => portalApi.get(`/marketplace/bids/${bid.id}/reveal`),
    enabled: won, staleTime: 5 * 60_000,
  })
  const early = useDisclosedIdentity(bid.request_id, !won && bid.identity_disclosed)
  const p: Person | undefined = won ? reveal.data : early.data
  if (won && reveal.isError) return <section className="bg-white rounded-xl border border-ink/[0.07] p-5 text-[13px] text-bad">The client’s details could not be loaded: {reveal.error.message}</section>
  if (!p) return null
  return (
    <section className="bg-emerald-50 rounded-xl border border-emerald-200 p-5">
      <h2 className="text-[13px] font-bold text-emerald-800 mb-2">The client</h2>
      {p.full_name && <div className="text-[16px] font-bold text-ink">{p.full_name}</div>}
      <div className="mt-1.5 space-y-1 text-[13px]">
        {p.email && <a href={`mailto:${p.email}`} className="block text-ficium hover:underline break-all">{p.email}</a>}
        {p.phone && <a href={`tel:${p.phone}`} className="block text-ficium hover:underline">{p.phone}</a>}
        {p.address && <div>{p.address}</div>}
        {p.date_of_birth && <div><span className="text-muted">Born </span>{p.date_of_birth}</div>}
        {p.document_number && <div><span className="text-muted">{market().id_document_label} </span>{p.document_number}</div>}
      </div>
      <p className="text-[12px] text-emerald-800/80 mt-3">
        {won && reveal.data ? `Shared ${dateTime(reveal.data.revealed_at)} when they accepted.` : 'Shared before acceptance with the client’s agreement.'} Confidential.
      </p>
    </section>
  )
}
