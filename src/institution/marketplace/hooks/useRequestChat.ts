// =============================================================
// Ficium Portal — client messages (institution side)
//
// Threads live in the Portal DB (marketplace.request_message) and are
// read and written through ficium-portal-api, which limits every query
// to the caller's own institution and product scope.
//
// No response carries a client id: `sender_label` is what the UI shows.
// =============================================================
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { portalApi } from '@/shared/lib/portalApi'
import { poll30s, useInvalidateOnVisible } from '@/shared/lib/polling'

export interface ChatMessage {
  id: string
  request_id: string
  sender_type: 'institution' | 'client'
  sender_label: string
  body: string
  kind: 'structured' | 'free'
  template_code: string | null
  params: Record<string, unknown>
  created_at: string
}

interface MessageTemplate {
  code: string
  label: string
  body_template: string
  params_schema: Record<string, unknown>
  sort_order: number
}

/** Why nobody can write: no offer the client can see yet, our offer ended, or another bank was chosen. */
export type ClosedReason = 'no_offer' | 'offer_ended' | 'other_accepted'

interface ChatThread {
  messages: ChatMessage[]
  is_open: boolean
  is_winner: boolean
  closed_reason: ClosedReason | null
  /** False for a closed thread, and for a role that only reads. */
  can_send: boolean
  can_send_free_text: boolean
  /** The client's name and contact details have reached this bank. */
  knows_client: boolean
  currency: string | null
}

/** One line of the Messages page. */
export interface ChatThreadSummary {
  request_id: string
  client_ref: string | null
  client_name: string | null
  product_label: string
  amount: number | string
  currency: string
  last_message_at: string
  last_side: 'borrower' | 'institution'
  last_body: string
  /** When the client's first unanswered message was sent; null when nothing waits. */
  waiting_since: string | null
  is_open: boolean
  is_winner: boolean
  closed_reason: ClosedReason | null
}

const threadsKey = ['chat-threads'] as const
const requestChatKey = (requestId: string) => ['request-chat', requestId] as const

/** The bank's conversations: the ones waiting for an answer first. */
export function useChatThreads(enabled = true) {
  useInvalidateOnVisible(threadsKey)
  return useQuery({
    queryKey: threadsKey,
    queryFn: () => portalApi.get<ChatThreadSummary[]>('/marketplace/messages'),
    enabled,
    staleTime: 0, // a waiting client shows as soon as the page opens
    refetchInterval: poll30s,
    refetchOnWindowFocus: true,
  })
}

export function useRequestChat(requestId: string) {
  useInvalidateOnVisible(requestChatKey(requestId))
  return useQuery({
    queryKey: requestChatKey(requestId),
    queryFn: () =>
      portalApi.get<ChatThread>(`/marketplace/requests/${requestId}/messages`),
    staleTime: 0,
    refetchInterval: poll30s,
    refetchOnWindowFocus: true,
  })
}

/** The set messages that fit this request's product. */
export function useMessageTemplates(requestId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['request-chat-templates', requestId],
    queryFn: () =>
      portalApi.get<MessageTemplate[]>(`/marketplace/requests/message-templates?request_id=${requestId}`),
    enabled,
    // Fixed per product: no need to ask again on every opening.
    staleTime: 30 * 60_000,
  })
}

export interface SendMessageInput {
  kind: 'structured' | 'free'
  template_code?: string | null
  params?: Record<string, unknown>
  body?: string
}

export function useSendMessage(requestId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: SendMessageInput) =>
      portalApi.post<ChatMessage>(
        `/marketplace/requests/${requestId}/messages`,
        input,
      ),
    // Refetch rather than push the returned row in: whether the thread is open can change
    // too. Returned, so the form stays busy until the message shows.
    onSuccess: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: requestChatKey(requestId) }),
      queryClient.invalidateQueries({ queryKey: threadsKey }),
    ]),
  })
}
