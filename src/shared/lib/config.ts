// =============================================================
// ficium-portal — per-environment public config
// One build is promoted unchanged from UAT to production on
// Cloudflare, so the API and auth URLs come from /config.js,
// written at deploy time (scripts/write-runtime-config.mjs).
// Locally and on Vercel, /config.js is an empty default and the
// VITE_ build values are used. There are no built-in addresses.
// =============================================================

export type AuthMode = "ficium-auth" | "keycloak"

export type PublicConfig = {
  apiUrl?: string
  authUrl?: string
  /** Which service signs bank users in. Absent = ficium-auth. */
  authMode?: AuthMode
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

function mode(value: unknown): AuthMode {
  return value === "keycloak" ? "keycloak" : "ficium-auth"
}

export const config: Readonly<PublicConfig> = Object.freeze({
  apiUrl:   pick(runtime.apiUrl,  import.meta.env.VITE_PORTAL_API_URL),
  authUrl:  pick(runtime.authUrl, import.meta.env.VITE_AUTH_URL),
  authMode: mode(runtime.authMode ?? import.meta.env.VITE_AUTH_MODE),
})
