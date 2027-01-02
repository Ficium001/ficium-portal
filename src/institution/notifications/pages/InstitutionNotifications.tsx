/**
 * Notifications (/notifications) — opened from the bell. What happened to offers, deals, approvals
 * and compliance. A notification leads to the page it is about.
 */
import { useNavigate } from 'react-router-dom'
import { BellOff } from 'lucide-react'
import { usePortalNotifications, useMarkPortalNotifRead, useMarkAllPortalNotifsRead } from '../hooks/usePortalNotifications'
import { MyEmails } from '../components/MyEmails'
import type { PortalNotification, PortalNotificationKind } from '../types/notifications'
import { SectionHeader, Btn, EmptyState, InlineAlert } from '@/institution/components/primitives'
import { PageFrame } from '@/shared/components/PageFrame'
import { locale } from '@/shared/lib/market'
import { DataList, Sub, optionsFrom } from '@/shared/ui/list/DataList'

const ABOUT: Record<PortalNotificationKind, string> = {
  bid_accepted: 'Offers', bid_rejected: 'Offers', bid_expired: 'Offers', request_closed: 'Requests', client_message: 'Messages',
  pipeline_advanced: 'Deals', pipeline_approved: 'Deals', approval_needed: 'Approvals', compliance_expiring: 'Compliance', system: 'Ficium',
  task_assigned: 'Tasks', task_done: 'Tasks', task_late: 'Tasks', answer_due: 'Offers', client_update: 'Offers',
  request_given: 'Requests', request_late: 'Requests', step_given: 'Deals', step_to_check: 'Deals', step_back: 'Deals', step_late: 'Deals', handed_over: 'Tasks',
  client_paper: 'Deals', client_done: 'Deals', client_slow: 'Deals', task_reply: 'Tasks',
}
const about = (n: PortalNotification) => ABOUT[n.kind] ?? 'Ficium'
const NEEDS_ACTION: PortalNotificationKind[] = ['approval_needed', 'compliance_expiring', 'task_assigned', 'task_late', 'answer_due', 'request_given', 'request_late', 'step_given', 'step_to_check', 'step_back', 'step_late', 'handed_over', 'client_done', 'client_slow', 'task_reply']
const needsAction = (n: PortalNotification) => NEEDS_ACTION.includes(n.kind) && !n.read_at

export default function InstitutionNotifications() {
  const navigate = useNavigate()
  const { data: items = [], isLoading, error } = usePortalNotifications()
  const { mutate: markOne } = useMarkPortalNotifRead()
  const { mutate: markAll, isPending } = useMarkAllPortalNotifsRead()
  const unread = items.filter((n) => !n.read_at).length
  return (
    <PageFrame>
      <SectionHeader title="Notifications" subtitle={unread > 0 ? `${unread} unread` : 'You have read everything.'}
        actions={unread > 0 && <Btn variant="secondary" size="sm" loading={isPending} onClick={() => markAll()}>Mark all as read</Btn>} />
      <MyEmails />
      {error ? <InlineAlert variant="error">Your notifications could not be loaded. Try again shortly.</InlineAlert> : (
        <DataList id="notifications" label="Notifications" items={items} loading={isLoading} rowKey={(n) => n.id}
          onOpen={(n) => { if (!n.read_at) markOne(n.id); if (n.link) navigate(n.link) }}
          search={(n) => `${n.title} ${n.body ?? ''}`} searchHint="Search notifications"
          filters={[
            { key: 'show', label: 'Show', options: [{ value: 'unread', label: 'Unread' }, { value: 'action', label: 'Needs action' }], test: (n, v) => (v === 'unread' ? !n.read_at : needsAction(n)) },
            { key: 'about', label: 'About', options: optionsFrom(items, about), test: (n, v) => about(n) === v },
          ]}
          columns={[
            { key: 'title', label: 'Notification', cell: (n) => (
              <span className="flex gap-2.5">
                <span className={`w-2 h-2 mt-1.5 rounded-full shrink-0 ${n.read_at ? '' : 'bg-ficium'}`} aria-label={n.read_at ? undefined : 'Unread'} role={n.read_at ? undefined : 'img'} />
                <span className={n.read_at ? 'font-normal' : ''}>{n.title}{n.body && <Sub>{n.body}</Sub>}</span>
              </span>) },
            { key: 'about', label: 'About', sort: about, cell: (n) => <>{about(n)}{needsAction(n) && <span className="block font-semibold text-amber-800">Needs action</span>}</> },
            { key: 'when', label: 'When', sort: (n) => n.created_at, cell: (n) => <span className="whitespace-nowrap">{new Date(n.created_at).toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' })}</span> },
          ]}
          empty={<EmptyState icon={BellOff} title="No notifications yet" description="Answers to your offers, deal updates and approvals appear here." />} />
      )}
    </PageFrame>
  )
}
