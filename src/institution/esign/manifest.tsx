/** E-signature — envelopes sent to borrower and countersigner, sealed on completion. */
import type { ModuleManifest } from '@/app/registry/types'
import type { EsignEnvelope } from '@/institution/types/approvalEngine'
import { DealSignaturesPanel } from '@/institution/pipeline/components/DealSignaturesPanel'
import { useDealEnvelopes } from '@/institution/pipeline/hooks/useDealEnvelopes'

const waiting = (e: EsignEnvelope) => e.status === 'sent' || e.status === 'partially_signed'

function SignaturesBadge({ deal }: { deal: { id: string } }) {
  const { data } = useDealEnvelopes(deal.id)
  const n = (data ?? []).filter(waiting).length
  return n > 0 ? <>{n} waiting</> : null
}

export const esignModule: ModuleManifest = {
  id: 'esign',
  stage: 'fulfilment',
  dealTabs: [{
    key: 'signatures', label: 'Signatures', moduleKey: 'inst:esign', order: 30,
    render: (deal) => (
      <DealSignaturesPanel
        pipelineId={deal.id}
        dealLabel={`${deal.product_label} — ref ${deal.consumer_ref}`}
        borrowerName={deal.borrower_name}
        borrowerEmail={deal.borrower_email}
      />
    ),
    Badge: SignaturesBadge,
  }],
}
