// =============================================================
// ficium-portal — sign-in client
//
// Keycloak only (ADR 0008; ficium-auth retired 11 Dec 2026). The browser is
// sent to Keycloak through this site's Worker (/auth/*). The Worker keeps the
// refresh token in an httpOnly cookie; the page only holds the 5-minute access
// token, in sessionStorage, never localStorage. Keycloak tokens prove identity
// only, so bank, role and name come from portal-api GET /session and are
// cached for this tab.
// =============================================================
import { SESSION_CONTEXT_KEY } from './market'
import { config } from './config'

// No fallback to a service's own address: every deployment sets it in
// /config.js or VITE_ values. A missing value points at .invalid (never
// resolves), so a misconfigured site fails closed instead of bypassing Cloudflare.
const API_URL = config.apiUrl ?? 'https://api-url-not-configured.invalid'

/** Hand the browser to the Worker, which sends it to Keycloak
 *  and brings it back to `returnTo` (a path on this site). */
export function startSignIn(returnTo = '/dashboard'): void {
  window.location.assign(`/auth/login?return=${encodeURIComponent(returnTo)}`)
}

function clearLocal(): void {
  sessionStorage.removeItem('ficium_at')
  sessionStorage.removeItem('ficium_at_exp')
  sessionStorage.removeItem(SESSION_CONTEXT_KEY)
}

/** The caller's bank, role and name as portal-api resolved them. */
async function loadSession(token: string): Promise<void> {
  try {
    const res = await fetch(`${API_URL}/session`, { headers: { Authorization: `Bearer ${token}` } })
    if (res.ok) sessionStorage.setItem(SESSION_CONTEXT_KEY, JSON.stringify(await res.json()))
    else sessionStorage.removeItem(SESSION_CONTEXT_KEY)
  } catch { /* keep the previous context; the next refresh retries */ }
}

// ── Logout ────────────────────────────────────────────────────
export async function signOut(): Promise<void> {
  try {
    await fetch('/auth/logout', {
      method: 'POST', credentials: 'same-origin', headers: { 'X-Ficium-Auth': '1' },
    })
  } catch { /* best effort */ }
  clearLocal()
}

// ── Token refresh ─────────────────────────────────────────────
// Singleton in-flight promise — every caller within the same refresh
// window awaits the SAME network request instead of firing its own.
let _refreshInFlight: Promise<string | null> | null = null

// Circuit breaker — once a refresh attempt fails, stop retrying for a
// cooldown window so a dead/rejected refresh cookie can't flood the
// auth server with concurrent 401s on every render.
const REFRESH_COOLDOWN_MS = 10_000
let _refreshFailedAt: number | null = null

/** Test-only: module state has no other reset hook between tests. */
export function __resetRefreshCircuitForTests(): void {
  _refreshFailedAt = null
}

async function doRefresh(): Promise<string | null> {
  try {
    const res = await fetch('/auth/refresh', {
      method: 'POST', credentials: 'same-origin', headers: { 'X-Ficium-Auth': '1' },
    })
    if (!res.ok) {
      _refreshFailedAt = Date.now()
      clearLocal()
      return null
    }
    const data = await res.json()
    sessionStorage.setItem('ficium_at', data.access_token)
    sessionStorage.setItem('ficium_at_exp', String(Date.now() + data.expires_in * 1000))
    await loadSession(data.access_token)
    _refreshFailedAt = null
    return data.access_token
  } catch {
    _refreshFailedAt = Date.now()
    return null
  }
}

export async function refreshToken(): Promise<string | null> {
  // Circuit open — a refresh just failed; don't hammer the auth server
  // again until the cooldown elapses. Concurrent callers fail fast.
  if (_refreshFailedAt && Date.now() - _refreshFailedAt < REFRESH_COOLDOWN_MS) {
    return null
  }
  // Dedup concurrent callers onto a single in-flight request.
  if (!_refreshInFlight) {
    _refreshInFlight = doRefresh().finally(() => { _refreshInFlight = null })
  }
  return _refreshInFlight
}

// ── Get current access token (auto-refresh if near expiry) ────
export function getAccessToken(): string | null {
  return sessionStorage.getItem('ficium_at')
}

export async function getValidAccessToken(): Promise<string | null> {
  const token = sessionStorage.getItem('ficium_at')
  const exp   = Number(sessionStorage.getItem('ficium_at_exp') ?? 0)
  // No token in this tab yet (new tab, reload, just back from sign-in):
  // the Worker's cookie may still hold a session.
  if (!token) return refreshToken()
  // Refresh if less than 60s remaining
  if (Date.now() > exp - 60_000) return refreshToken()
  return token
}

// ── Check if session exists ───────────────────────────────────
export function hasSession(): boolean {
  return !!sessionStorage.getItem('ficium_at')
}

// ── Get current user (no network call) ────────────────────────
// The token's claims with the cached /session context on top (bank, role,
// name are not in the token).
export function getTokenPayload(): Record<string, unknown> | null {
  const token = sessionStorage.getItem('ficium_at')
  if (!token) return null
  try {
    const [, payload] = token.split('.')
    if (!payload) return null
    const claims = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
    const ctx = JSON.parse(sessionStorage.getItem(SESSION_CONTEXT_KEY) ?? 'null')
    return ctx ? { ...claims, ...ctx } : claims
  } catch { return null }
}
