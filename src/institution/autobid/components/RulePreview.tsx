/** What a rule would have done with the requests this bank saw lately. Nothing is sent. */
import { InlineAlert } from '@/institution/components/primitives'
import { formatRate } from '@/shared/lib/format'
import { mur, pricingWhy, productLabel } from '../lib/labels'
import type { PreviewResult } from '../types'

export function RulePreview({ preview }: { preview: PreviewResult }) {
  return (
    <InlineAlert variant="info">
      Over the last {preview.days} days this rule would have bid on <strong>{preview.would_bid}</strong> of{' '}
      {preview.requests_checked} requests, {mur(preview.total_amount)} in total.
      {!!preview.declined_by_grid && <> It chose not to bid on {preview.declined_by_grid} that matched.</>}
      {preview.sample.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-[13px]">
          {preview.sample.slice(0, 5).map((s) => (
            <li key={s.request_id}>
              {productLabel(s.product)} · {mur(s.amount)} · {s.term_months} mo · tier {s.tier_name ?? s.risk_tier ?? '—'}
              {s.bid ? ` → ${s.bid.rate_pct}% on ${mur(s.bid.amount)} for ${s.bid.term_months} mo` : ` → no bid${s.reason ? `: ${s.reason}` : ''}`}
              {s.quote?.apr != null && <>, {s.quote.apr_label ?? 'APR'} {formatRate(s.quote.apr)}, {mur(s.quote.monthly_total ?? 0)} a month</>}
              {s.bid && pricingWhy(s.pricing) && <span className="text-muted"> ({pricingWhy(s.pricing)})</span>}
            </li>
          ))}
        </ul>
      )}
    </InlineAlert>
  )
}
