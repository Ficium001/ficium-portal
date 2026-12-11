// =============================================================
// ficium-portal — per-environment public config
// One build is promoted unchanged from UAT to production on
// Cloudflare, so the API URL comes from /config.js, written at
// deploy time (scripts/write-runtime-config.mjs). Locally and on
// Vercel, /config.js is an empty default and the VITE_ build
// values are used. There are no built-in addresses.
// Sign-in needs no address here: it goes through this site's
// Worker (/auth/*) to Keycloak.
// =============================================================

export type PublicConfig = {
  apiUrl?: string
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

export const config: Readonly<PublicConfig> = Object.freeze({
  apiUrl: pick(runtime.apiUrl, import.meta.env.VITE_PORTAL_API_URL),
})
