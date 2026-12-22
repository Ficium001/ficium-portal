// =============================================================
// Ficium Portal — borrower identity disclosed to a named bidder
//
// Ficium decides whether this bank bids with its name or anonymously
// (portal admin site, four-eyes). When it bids with its name AND the
// borrower agreed, the borrower side sends this bank — and only this
// bank — the borrower's identity once it has bid (contract 1.11.0,
// portal-api db/107). Items Ficium lets every bank see from posting
// (db/113) come here too. Any item may be missing. 404 when there is
// nothing: anonymous client, anonymous bank, no consent, or
// not received yet. Same 5-minute cache as the acceptance reveal.
// =============================================================
import { useQuery } from '@tanstack/react-query'

import { portalApi } from '@/shared/lib/portalApi'

export interface DisclosedIdentity {
  request_id:       string
  bid_id?:          string | null
  full_name?:       string | null
  email?:           string | null
  phone?:           string | null
  address?:         string | null
  date_of_birth?:   string | null
  document_number?: string | null
  disclosed_at:     string
}

export function useDisclosedIdentity(requestId: string, enabled: boolean) {
  return useQuery<DisclosedIdentity>({
    queryKey:  ['disclosed-identity', requestId],
    queryFn:   () => portalApi.get<DisclosedIdentity>(`/marketplace/requests/${requestId}/identity`),
    enabled,
    retry:     false,
    staleTime: 5 * 60 * 1000,
  })
}
