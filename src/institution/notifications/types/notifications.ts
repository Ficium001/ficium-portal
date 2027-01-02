// =============================================================
// Ficium — Institution Portal Notification Types
// Module: inst:notifications — self-contained
// =============================================================

export type PortalNotificationKind =
  | 'bid_accepted'
  | 'bid_rejected'
  | 'bid_expired'
  | 'request_closed'
  | 'pipeline_advanced'
  | 'pipeline_approved'
  | 'approval_needed'
  | 'compliance_expiring'
  | 'client_message'
  | 'task_assigned'
  | 'task_done'
  | 'task_late'
  | 'answer_due'
  | 'client_update'
  | 'request_given'
  | 'request_late'
  | 'step_given'
  | 'step_to_check'
  | 'step_back'
  | 'step_late'
  | 'handed_over'
  | 'client_paper'
  | 'client_done'
  | 'client_slow'
  | 'task_reply'
  | 'system'

export interface PortalNotification {
  id:         string
  kind:       PortalNotificationKind
  title:      string
  body:       string | null
  link:       string | null
  read_at:    string | null
  created_at: string
  metadata?:  Record<string, unknown> | null
}
