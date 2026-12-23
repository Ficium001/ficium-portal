/** Changes to who approves credit that wait for a second administrator. Until then the current setup applies. */
import { Link } from 'react-router-dom'
import { InlineAlert } from '@/institution/components/primitives'
import { useApprovalQueue } from '@/institution/hooks/useInstitution'

const WORDS = {
  'approval.member_add': 'Add to',
  'approval.member_end': 'Take off',
  'approval.rule_add': 'Add',
  'approval.cover_add': 'Arrange',
} as const
type ApprovalChange = keyof typeof WORDS

/** "Take off Credit Committee: Asha", "Add approval rule 10". Only a committee's name keeps its capital. */
const sentence = (kind: ApprovalChange, label?: string | null) => {
  const what = label ?? 'a change'
  return `${WORDS[kind]} ${kind.startsWith('approval.member') ? what : what.charAt(0).toLowerCase() + what.slice(1)}`
}

/** Every internal request the server gives in one page: a waiting change must not hide behind others. */
const ALL = 200

export function WaitingChanges({ kinds }: { kinds: ApprovalChange[] }) {
  const { data } = useApprovalQueue('internal', 'pending', ALL)
  const waiting = (data?.items ?? []).filter((a) => (kinds as string[]).includes(a.action_category))
  if (!waiting.length) return null
  const mine = waiting.every((a) => a.is_mine)
  return (
    <InlineAlert variant="warning">
      <p className="font-semibold">Waiting for a second administrator</p>
      <ul className="mt-1 space-y-0.5">
        {waiting.map((a) => (
          <li key={a.id}>{sentence(a.action_category as ApprovalChange, a.resource_label)}{a.is_mine ? ' (you asked)' : ''}</li>
        ))}
      </ul>
      <p className="mt-1">
        Nothing changes until it is approved. {mine
          ? 'Another administrator can approve it in Approvals.'
          : <Link to="/inbox?section=internal" className="font-semibold underline">Open approvals</Link>}
      </p>
    </InlineAlert>
  )
}

/** Why the server refused, in its own words. */
export function Refused({ by }: { by: { error: Error | null; reset: () => void }[] }) {
  return <>{by.filter((m) => m.error).map((m, i) => <InlineAlert key={i} variant="error" onDismiss={m.reset}>{m.error!.message}</InlineAlert>)}</>
}
