/**
 * Across the portal while an on-premise bank's own database does not answer. Pages still open, with words where
 * the client's details would be; this says why, and asks again until they are back.
 */
import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useBankDataProblem } from '@/shared/lib/bankData'

const WHY: Record<string, string> = {
  not_connected: 'Your bank’s database is not connected to Ficium.',
  hourly_limit: 'Your bank’s own limit on how many clients can be opened in an hour was reached.',
  database: 'Your bank’s database refused to answer.',
}
const AGAIN_MS = 30_000

export default function BankDataBanner({ manage }: { /** Where this person can look at the connection. */ manage?: string }) {
  const problem = useBankDataProblem()
  const qc = useQueryClient()
  const before = useRef(problem)
  useEffect(() => {
    // It is back: whatever was read meanwhile still has words where the details belong.
    if (before.current && !problem) void qc.invalidateQueries()
    before.current = problem
    if (!problem) return
    const again = setInterval(() => { void qc.invalidateQueries() }, AGAIN_MS)
    return () => clearInterval(again)
  }, [problem, qc])
  if (!problem) return null
  return (
    <div role="status" className="bg-amber-50 border-b border-amber-200 text-[13px] text-amber-900 px-4 py-2 flex flex-wrap items-center gap-x-3 gap-y-1">
      <strong className="font-semibold">{WHY[problem] ?? 'Your bank’s database can’t be reached.'}</strong>
      <span>Client details and documents are kept there, so they are missing here until it answers. Nothing is lost.</span>
      {manage && <Link to={manage} className="font-semibold underline underline-offset-2 hover:no-underline">Look at the connection</Link>}
    </div>
  )
}
