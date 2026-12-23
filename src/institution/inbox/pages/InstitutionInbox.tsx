/**
 * /inbox?section=<queue> — one approval queue per page. Queues are contributed by modules
 * (manifest.inboxQueues) and listed in the menu under Approvals. Without a section, or with one
 * this person can't open, the first queue they have is shown.
 */
import { useSearchParams } from 'react-router-dom'
import { CircleSlash } from 'lucide-react'
import { INBOX_QUEUES } from '@/app/registry/select'
import { useModulesAccess } from '@/shared/hooks/useModuleAccess'
import { PageFrame } from '@/shared/components/PageFrame'
import { EmptyState, SkeletonCard } from '@/institution/components/primitives'

const KEYS = INBOX_QUEUES.map((q) => q.moduleKey)

export default function InstitutionInbox() {
  const [params] = useSearchParams()
  const access = useModulesAccess(KEYS)
  if (access.isLoading) return <PageFrame><SkeletonCard /></PageFrame>
  const mine = INBOX_QUEUES.filter((q) => access.allowed[q.moduleKey])
  const queue = mine.find((q) => q.key === params.get('section')) ?? mine[0]
  if (!queue) {
    return (
      <PageFrame>
        <EmptyState icon={CircleSlash} title="You have no approval queues"
          description="Ask your bank’s administrator if you should be reviewing requests." />
      </PageFrame>
    )
  }
  return <div key={queue.key}>{queue.element}</div>
}
