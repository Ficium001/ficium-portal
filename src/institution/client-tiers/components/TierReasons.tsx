/** A client's tier, and why it isn't a better one. */
import { tierReasons, type ClientTier } from '../lib/tiers'

export function TierReasons({ tier }: { tier: ClientTier | null | undefined }) {
  const why = tierReasons(tier)
  if (!why.length) return null
  return (
    <details className="rounded-xl border border-line bg-white px-4 py-3 text-[13.5px]">
      <summary className="cursor-pointer font-semibold text-ink">Why this tier</summary>
      <ul className="mt-2 space-y-1.5 text-ink/80">{why.map((w) => <li key={w}>{w}</li>)}</ul>
    </details>
  )
}
