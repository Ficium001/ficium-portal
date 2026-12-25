// =============================================================
// Ficium — Institution Portal Notifications API
// Through ficium-portal-api. Portal users sign in with Keycloak, so a
// direct Supabase read had no session and returned 401 (every 30 s).
// =============================================================
import { portalApi } from '@/shared/lib/portalApi'
import type { PortalNotification } from '../types/notifications'

export const getPortalNotifications = (limit = 50) =>
  portalApi.get<PortalNotification[]>(`/notifications?limit=${limit}`)

export type NewRequestEmails = 'at_once' | 'daily' | 'off'
export interface MyEmails { email: string; new_requests: NewRequestEmails }
export const getMyEmails = () => portalApi.get<MyEmails>('/notifications/emails')
export const chooseMyEmails = (new_requests: NewRequestEmails) => portalApi.put<MyEmails>('/notifications/emails', { new_requests })

export const getPortalUnreadCount = async (): Promise<number> =>
  (await portalApi.get<{ unread: number }>('/notifications/unread-count')).unread

export const markPortalNotificationRead = (id: string) =>
  portalApi.post<{ ok: boolean }>(`/notifications/${id}/mark-read`, {})

export const markAllPortalNotificationsRead = () =>
  portalApi.post<{ ok: boolean }>('/notifications/mark-all-read', {})
