/**
 * The bank's market: its currency, how dates and numbers are written there, and what the
 * national ID is called. From portal-api GET /session (catalog.market_rule), cached with the
 * rest of the session; Mauritius until it arrives. Nothing on a screen should name a
 * currency or a locale itself: use these, or the formatters in format.ts.
 */
export interface Market { country: string; currency: string; locale: string; id_document_label: string }

export const SESSION_CONTEXT_KEY = 'ficium_ctx'
const HOME: Market = { country: 'MU', currency: 'MUR', locale: 'en-MU', id_document_label: 'NIC' }

let lastRaw: string | null = null
let last: Market = HOME

export function market(): Market {
  const raw = sessionStorage.getItem(SESSION_CONTEXT_KEY)
  if (raw === lastRaw) return last
  lastRaw = raw
  try {
    last = { ...HOME, ...((JSON.parse(raw ?? 'null') as { market?: Partial<Market> } | null)?.market ?? {}) }
  } catch { last = HOME }
  return last
}

export const currency = (): string => market().currency
export const locale   = (): string => market().locale
