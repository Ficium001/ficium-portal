/** The client doesn't qualify for the amount they asked: says why, and offers the most they do qualify for. */
import { Btn, InlineAlert } from '@/institution/components/primitives'
import { formatRate } from '@/shared/lib/format'
import { money, type Eligible } from '../lib/bids'

/** What the client reads if the person pricing doesn't write their own. */
const REASON = {
  income: 'This is the most we can lend on your income and current repayments.',
  product: 'This is the most we lend for this product.',
} as const

export function CounterOffer({ found, amount, currency, onUse }: {
  found: Eligible; /** The amount in the form now. */ amount: number; currency: string
  /** Absent: the offer is split by product, so one amount can't be filled in. */
  onUse?: (amount: number, reason: string) => void
}) {
  // Already at or below what they qualify for.
  if (found.amount !== null && amount <= found.amount) return null
  const why = found.limited_by === 'income' && found.share !== null && found.asked_share !== null
    ? `The amount asked would take ${formatRate(found.asked_share)} of the client’s income in repayments. Your limit is ${formatRate(found.share)}.`
    : 'The client asked for more than your maximum for this product.'
  return (
    <InlineAlert variant="warning">
      <p>{why}</p>
      {found.amount === null
        ? <p className="mt-1">No amount fits your limits at these terms. A longer term or a lower rate may change that.</p>
        : <>
            <p className="mt-1">At these terms they qualify for up to <strong className="font-semibold">{money(found.amount, currency)}</strong>.
              {found.limited_by === 'income' && ' This uses the income on their Ficium profile, so check it.'}</p>
            {onUse && <Btn size="sm" variant="secondary" className="mt-2" onClick={() => onUse(found.amount!, REASON[found.limited_by])}>Offer {money(found.amount, currency)}</Btn>}
          </>}
    </InlineAlert>
  )
}
