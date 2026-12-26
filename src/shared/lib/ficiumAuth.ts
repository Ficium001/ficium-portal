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

/** Sent on `window` when the session ended by itself: PortalRoute then shows the sign-in page. */
export const SIGNED_OUT = 'ficium:signed-out'

function clearLocal(chosen = false): void {
  const had = hasSession() && !chosen
  sessionStorage.removeItem('ficium_at')
  sessionStorage.removeItem('ficium_at_exp')
  sessionStorage.removeItem(SESSION_CONTEXT_KEY)
  if (had) window.dispatchEvent(new Event(SIGNED_OUT))
}

/** The sign-in service did not answer. That says nothing about the session, so nobody is signed out for it. */
export class SignInUnreachable extends Error {
  constructor() {
    super('We can’t reach Ficium. Check your connection and try again.')
    this.name = 'SignInUnreachable'
  }
}

/** The caller's bank, role and name as portal-api resolved them. False when it did not answer and nothing is known
 *  from before: without them somebody with an account would read that they have none. */
async function loadSession(token: string): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}/session`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000) })
    if (res.ok) sessionStorage.setItem(SESSION_CONTEXT_KEY, JSON.stringify(await res.json()))
    else if (res.status < 500) sessionStorage.removeItem(SESSION_CONTEXT_KEY)
    if (res.status < 500) return true
  } catch { /* the next refresh asks again */ }
  return sessionStorage.getItem(SESSION_CONTEXT_KEY) !== null
}

// ── Logout ────────────────────────────────────────────────────
/** `chosen`: the person pressed Sign out, or was away too long. The caller decides where they go. */
export async function signOut(chosen = false): Promise<void> {
  try {
    await fetch('/auth/logout', {
      method: 'POST', credentials: 'same-origin', headers: { 'X-Ficium-Auth': '1' }, signal: AbortSignal.timeout(10_000),
    })
  } catch { /* best effort */ }
  clearLocal(chosen)
}

// ── Token refresh ─────────────────────────────────────────────
// Singleton in-flight promise — every caller within the same refresh
// window awaits the SAME network request instead of firing its own.
let _refreshInFlight: Promise<string | null> | null = null

// Circuit breaker — once a refresh attempt fails, stop retrying for a
// cooldown window so a dead/rejected refresh cookie can't flood the
// auth server with concurrent 401s on every render.
const COOLDOWN_MS = { refused: 10_000, unreachable: 2_000 }
let _failed: { how: keyof typeof COOLDOWN_MS; at: number } | null = null

/** Test-only: module state has no other reset hook between tests. */
export function __resetRefreshCircuitForTests(): void {
  _failed = null
}

/** A new token, or null when the session is over. Throws SignInUnreachable when nobody can say. */
async function doRefresh(): Promise<string | null> {
  let status: number
  try {
    const res = await fetch('/auth/refresh', {
      method: 'POST', credentials: 'same-origin', headers: { 'X-Ficium-Auth': '1' }, signal: AbortSignal.timeout(15_000),
    })
    status = res.status
    if (res.ok) {
      const data = await res.json()
      if (!(await loadSession(data.access_token))) throw new SignInUnreachable()
      sessionStorage.setItem('ficium_at', data.access_token)
      sessionStorage.setItem('ficium_at_exp', String(Date.now() + data.expires_in * 1000))
      _failed = null
      return data.access_token
    }
  } catch { status = 0 }
  // The Worker answers 401 when the session is over, and 502 when Keycloak did not answer.
  if (status < 400 || status >= 500 || status === 408 || status === 429) {
    _failed = { how: 'unreachable', at: Date.now() }
    throw new SignInUnreachable()
  }
  _failed = { how: 'refused', at: Date.now() }
  clearLocal()
  return null
}

export async function refreshToken(): Promise<string | null> {
  // Circuit open — a refresh just failed; don't hammer the auth server
  // again until the cooldown elapses. Concurrent callers fail fast.
  if (_failed && Date.now() - _failed.at < COOLDOWN_MS[_failed.how]) {
    if (_failed.how === 'refused') return null
    throw new SignInUnreachable()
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
  if (Date.now() <= exp - 60_000) return token
  // Less than a minute left: ask for a new one, and use up this one if nobody answers.
  try { return await refreshToken() }
  catch (e) { if (Date.now() < exp) return token; throw e }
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
