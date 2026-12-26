// =============================================================
// ficium-portal — per-environment public config
// One build is promoted unchanged from UAT to production on
// Cloudflare, so the API URL comes from /config.js, written at
// deploy time (scripts/write-runtime-config.mjs). Locally and on
// Vercel, /config.js is an empty default and the VITE_ build
// values are used. There are no built-in addresses.
// Sign-in needs no address here: it goes through this site's
// Worker (/auth/*) to Keycloak.
//
// A bank can have its own copy of the API (ficium-infra ADR 0001).
// The page then calls that copy, decided by the address it was opened
// on: absa.portal.ficium.net -> absa-api.ficium.net. Which banks do is
// a list in config.js. That is only the way there: a copy itself
// refuses anybody who did not sign in with its own bank.
// =============================================================

export type PublicConfig = {
  apiUrl?: string
  /** Banks with their own copy, by their address part. */
  banksOwnApi?: readonly string[]
  /** https://{bank}-api.ficium.net */
  bankApiUrl?: string
  /** .portal.ficium.net */
  bankHostSuffix?: string
}

declare global {
  interface Window {
    __FICIUM_CONFIG__?: PublicConfig
  }
}

const runtime: PublicConfig =
  (typeof window !== "undefined" && window.__FICIUM_CONFIG__) || {}

function pick(runtimeValue: string | undefined, buildValue: unknown): string | undefined {
  if (runtimeValue) return runtimeValue
  return typeof buildValue === "string" && buildValue ? buildValue : undefined
}

/** The API for the address this page was opened on. */
export function apiUrlFor(host: string, c: PublicConfig): string | undefined {
  const { banksOwnApi, bankApiUrl, bankHostSuffix } = c
  if (!banksOwnApi?.length || !bankApiUrl || !bankHostSuffix) return c.apiUrl
  const h = host.toLowerCase()
  const bank = h.endsWith(bankHostSuffix) ? h.slice(0, -bankHostSuffix.length) : ""
  return banksOwnApi.includes(bank) ? bankApiUrl.replace("{bank}", bank) : c.apiUrl
}

export const config: Readonly<{ apiUrl?: string }> = Object.freeze({
  apiUrl: apiUrlFor(window.location.hostname, {
    ...runtime,
    apiUrl: pick(runtime.apiUrl, import.meta.env.VITE_PORTAL_API_URL),
  }),
})
