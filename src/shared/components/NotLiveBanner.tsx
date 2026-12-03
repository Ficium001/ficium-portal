/**
 * Shown across the portal while the bank is not live yet (portal-api db/086).
 * Everything can be set up now; the marketplace opens once Ficium approves.
 */
import { Link } from 'react-router-dom'
import { useLive } from '@/institution/hooks/useLive'

export default function NotLiveBanner() {
  const { live } = useLive()
  if (live !== false) return null
  return (
    <div role="status" className="bg-amber-50 border-b border-amber-200 text-[13px] text-amber-900 px-4 py-2 flex flex-wrap items-center gap-x-3 gap-y-1">
      <strong className="font-semibold">Your bank is not live yet.</strong>
      <span>Set up your users, products and documents now. The marketplace opens once Ficium approves your bank.</span>
      <Link to="/onboarding" className="font-semibold underline underline-offset-2 hover:no-underline">Upload compliance documents</Link>
    </div>
  )
}

/** Marketplace pages: what to show instead of requests while not live. */
export function NotLiveNotice() {
  return (
    <div className="bg-white border border-line rounded-card shadow-card p-8 text-center max-w-xl mx-auto">
      <h2 className="font-display text-xl font-bold text-ink mb-2">The marketplace opens when your bank is live</h2>
      <p className="text-muted text-[14px] leading-relaxed">
        Borrower requests, bids and offers become available once Ficium approves your bank. Meanwhile, set up your
        users, products and approval rules, and upload your compliance documents.
      </p>
      <Link to="/onboarding" className="inline-block mt-5 bg-ficium text-white font-semibold py-2.5 px-5 rounded-xl hover:bg-ficium-deep no-underline">
        Upload compliance documents
      </Link>
    </div>
  )
}
