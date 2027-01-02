/** A change that was sent and waits for a second person. */
import { Link } from 'react-router-dom'
import { InlineAlert } from '@/institution/components/primitives'
import { locale } from '@/shared/lib/market'
import type { Pending } from '../departments'

const day = (s: string) => new Date(s).toLocaleDateString(locale(), { day: 'numeric', month: 'long' })

export const Waiting = ({ p }: { p: Pending }) => (
  <InlineAlert variant="warning">
    <p className="font-semibold">A change waits for a second person</p>
    <p className="mt-1">{p.maker_name ?? 'A colleague'} asked on {day(p.created_at)}{p.reason && `: ${p.reason}`}. Until then nothing changes.{' '}
      <Link to="/inbox?section=internal" className="font-semibold underline">Open approvals</Link></p>
  </InlineAlert>
)
