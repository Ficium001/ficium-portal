/**
 * On-premise banks keep their clients' details in their own database, and portal-api asks it while it answers.
 * The header Ficium-Bank-Data says how that went: "ok", or why the details are missing from this answer.
 */
import { useSyncExternalStore } from 'react'

let problem: string | null = null
const watching = new Set<() => void>()

export function noteBankData(headers: Headers) {
  const said = headers.get('Ficium-Bank-Data')
  if (said === null) return                       // this answer needed nothing from the bank
  const now = said === 'ok' ? null : said
  if (now === problem) return
  problem = now
  watching.forEach((tell) => tell())
}

const watch = (tell: () => void) => { watching.add(tell); return () => { watching.delete(tell) } }

/** Why client details are missing right now, or null: they are not. */
export const useBankDataProblem = () => useSyncExternalStore(watch, () => problem)
