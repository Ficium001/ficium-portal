/** The Developers pages' data: portal-api /api-keys (calls, usage, alert) and /webhooks/deliveries. */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { portalApi } from '@/shared/lib/portalApi'
import { poll30s } from '@/shared/lib/polling'

/** One call a bank's system made. */
export interface ApiCall {
  id: number
  at: string
  request_id: string
  /** The call's name in the reference, and its page there. */
  title: string
  docs: string
  /** Null: an address that does not exist. */
  operation: string | null
  method: string
  path: string
  status: number
  duration_ms: number
  client_ip: string | null
  /** The code and sentence the caller got, what the code means and what to do. Null when the call worked. */
  error: string | null
  message: string | null
  means: string | null
  fix: string | null
  api_key_id: string
  key_label: string
  key_prefix: string
}

/** One event to one endpoint. */
export interface WebhookDelivery {
  id: string
  webhook_id: string
  endpoint: string
  event_id: string
  event_type: string
  title: string
  status: 'pending' | 'retrying' | 'delivered' | 'failed' | 'abandoned'
  attempts: number
  created_at: string
  last_attempt_at: string | null
  next_retry_at: string | null
  resent_at: string | null
  /** The bank's own server: its answer, or why there was none. */
  response_status: number | null
  response_body: string | null
  /** What was sent, field for field. */
  body: Record<string, unknown>
}

interface Page<Row> { rows: Row[]; next: Record<string, string | number> | null }

export interface Tally { calls: number; failed: number; p95_ms: number | null }
export interface Usage extends Tally {
  bar_hours: number
  time_zone: string
  bars: { at: string; calls: number; failed: number }[]
  errors: (Tally & { error: string; means?: string; fix?: string })[]
  operations: (Tally & { operation: string; title: string; method: string | null; path: string | null })[]
  keys: (Tally & { api_key_id: string; label: string; key_prefix: string })[]
  alert: Alert
}
export interface Alert { enabled: boolean; percent: number; failing_since: string | null }
export type Period = 'day' | 'week' | 'month'

const USAGE = ['api-usage'] as const

export function useUsage(period: Period) {
  return useQuery<Usage>({
    queryKey: [...USAGE, period],
    queryFn: () => portalApi.get<Usage>(`/api-keys/usage?period=${period}`),
    refetchInterval: poll30s,
    placeholderData: (previous) => previous,         // another period: the old graph stays until the new one is here
  })
}

export function useSetAlert() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (alert: { enabled: boolean; percent: number }) => portalApi.put<Alert>('/api-keys/alert', alert),
    onSuccess: (alert) => {
      qc.setQueriesData<Usage>({ queryKey: USAGE }, (u) => u && { ...u, alert })
    },
  })
}

/** A log the server pages and filters, newest first. New rows show up by themselves, until the reader goes back in time. */
function useLog<Row>(key: string[], path: string, rows: string, filters: Record<string, string>) {
  return useInfiniteQuery({
    queryKey: [...key, filters],
    queryFn: async ({ pageParam }): Promise<Page<Row>> => {
      const asked = Object.entries({ ...filters, ...pageParam }).filter(([, v]) => v !== '').map(([k, v]) => [k, String(v)])
      const got = await portalApi.get<{ next: Page<Row>['next'] } & Record<string, unknown>>(`${path}?${new URLSearchParams(asked)}`)
      return { rows: got[rows] as Row[], next: got.next }
    },
    initialPageParam: {} as NonNullable<Page<Row>['next']>,
    getNextPageParam: (last) => last.next,
    staleTime: 0,
    refetchInterval: (query) => query.state.data?.pages.length === 1 && poll30s(),
  })
}

export const useApiCalls = (filters: Record<string, string>) =>
  useLog<ApiCall>(['api-calls'], '/api-keys/calls', 'calls', filters)
/** Under 'webhooks', so it is read again after anything is done to an endpoint. */
export const useEvents = (filters: Record<string, string>) =>
  useLog<WebhookDelivery>(['webhooks', 'deliveries'], '/webhooks/deliveries', 'deliveries', filters)
