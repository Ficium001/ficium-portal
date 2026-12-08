// =============================================================
// ficium-portal — sign-in client
//
// Two modes, chosen per environment by config.authMode:
//   ficium-auth (default): username/password to ficium-auth, which keeps
//     the refresh token in its own httpOnly cookie.
//   keycloak: the browser is sent to Keycloak through this site's Worker
//     (/auth/*, ADR 0008 step 2e). The Worker keeps the refresh token in an
//     httpOnly cookie; the page only holds the 5-minute access token.
//     Keycloak tokens prove identity only, so bank, role and name come from
//     portal-api GET /session and are cached for this tab.
// Either way the access token sits in sessionStorage, never localStorage.
// =============================================================
import { config } from './config'

// No fallback to a service's own address: every deployment sets these in
// /config.js or VITE_ values. A missing value points at .invalid (never
// resolves), so a misconfigured site fails closed instead of bypassing Cloudflare.
export const AUTH_URL = config.authUrl ?? 'https://auth-url-not-configured.invalid'

export const authMode = config.authMode ?? 'ficium-auth'
const KEYCLOAK = authMode === 'keycloak'
const API_URL = config.apiUrl ?? 'https://api-url-not-configured.invalid'
const CTX_KEY = 'ficium_ctx'

/** Keycloak mode: hand the browser to the Worker, which sends it to Keycloak
 *  and brings it back to `returnTo` (a path on this site). */
export function startSignIn(returnTo = '/dashboard'): void {
  window.location.assign(`/auth/login?return=${encodeURIComponent(returnTo)}`)
}

function clearLocal(): void {
  sessionStorage.removeItem('ficium_at')
  sessionStorage.removeItem('ficium_at_exp')
  sessionStorage.removeItem(CTX_KEY)
}

/** Keycloak mode: the caller's bank, role and name as portal-api resolved them. */
async function loadSession(token: string): Promise<void> {
  try {
    const res = await fetch(`${API_URL}/session`, { headers: { Authorization: `Bearer ${token}` } })
    if (res.ok) sessionStorage.setItem(CTX_KEY, JSON.stringify(await res.json()))
    else sessionStorage.removeItem(CTX_KEY)
  } catch { /* keep the previous context; the next refresh retries */ }
}

export interface AuthTokens {
  access_token:  string
  token_type:    string
  expires_in:    number
  mfa_required?: boolean
  mfa_token?:    string
}

export interface AuthError {
  error:   string
  message: string
}

// ── Login ─────────────────────────────────────────────────────
export async function signIn(
  username: string,
  password: string,
): Promise<{ tokens: AuthTokens; must_change_password: boolean; error: null } | { tokens: null; must_change_password: false; error: string }> {
  try {
    const res = await fetch(`${AUTH_URL}/auth/login`, {
      method:      'POST',
      credentials: 'include',          // receive httpOnly refresh cookie
      headers:     { 'Content-Type': 'application/json' },
      body:        JSON.stringify({ username, password }),
    })
    const data = await res.json()
    if (!res.ok) {
      const msg = data?.message ?? data?.detail ?? 'Incorrect email or password.'
      return { tokens: null, must_change_password: false, error: msg }
    }
    // Store access token in memory (sessionStorage — never localStorage)
    sessionStorage.setItem('ficium_at', data.access_token)
    sessionStorage.setItem('ficium_at_exp', String(Date.now() + data.expires_in * 1000))
    return { tokens: data, must_change_password: !!data.must_change_password, error: null }
  } catch {
    return { tokens: null, must_change_password: false, error: 'Unable to reach the authentication service. Try again.' }
  }
}

// ── Logout ────────────────────────────────────────────────────
export async function signOut(): Promise<void> {
  if (KEYCLOAK) {
    try {
      await fetch('/auth/logout', {
        method: 'POST', credentials: 'same-origin', headers: { 'X-Ficium-Auth': '1' },
      })
    } catch { /* best effort */ }
    clearLocal()
    return
  }
  try {
    await fetch(`${AUTH_URL}/auth/logout`, {
      method:      'POST',
      credentials: 'include',
      headers:     { 'Authorization': `Bearer ${getAccessToken()}` },
    })
  } catch { /* best effort */ }
  sessionStorage.removeItem('ficium_at')
  sessionStorage.removeItem('ficium_at_exp')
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

async function doKeycloakRefresh(): Promise<string | null> {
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

async function doRefresh(): Promise<string | null> {
  if (KEYCLOAK) return doKeycloakRefresh()
  try {
    const res = await fetch(`${AUTH_URL}/auth/refresh`, {
      method:      'POST',
      credentials: 'include',   // sends httpOnly refresh cookie
    })
    if (!res.ok) {
      _refreshFailedAt = Date.now()
      // Refresh cookie is dead - the access token still sitting in
      // sessionStorage is now stale. Leaving it there makes hasSession()
      // lie (it only checks presence, not validity), which sends the
      // login page's "already signed in" redirect straight back to a
      // dashboard that will fail auth again - an infinite bounce between
      // /login and /dashboard. Clear it here, at the source of truth for
      // "did the refresh actually work", rather than in every consumer.
      sessionStorage.removeItem('ficium_at')
      sessionStorage.removeItem('ficium_at_exp')
      return null
    }
    const data = await res.json()
    sessionStorage.setItem('ficium_at', data.access_token)
    sessionStorage.setItem('ficium_at_exp', String(Date.now() + data.expires_in * 1000))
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
  // Keycloak mode: no token in this tab yet (new tab, reload, just back from
  // sign-in) — the Worker's cookie may still hold a session.
  if (!token) return KEYCLOAK ? refreshToken() : null
  // Refresh if less than 60s remaining
  if (Date.now() > exp - 60_000) return refreshToken()
  return token
}

// ── Check if session exists ───────────────────────────────────
export function hasSession(): boolean {
  return !!sessionStorage.getItem('ficium_at')
}

// ── Get current user (no network call) ────────────────────────
// ficium-auth: the token's claims. Keycloak: the token's claims with the
// cached /session context on top (bank, role, name are not in the token).
export function getTokenPayload(): Record<string, unknown> | null {
  const token = sessionStorage.getItem('ficium_at')
  if (!token) return null
  try {
    const [, payload] = token.split('.')
    if (!payload) return null
    const claims = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
    if (!KEYCLOAK) return claims
    const ctx = JSON.parse(sessionStorage.getItem(CTX_KEY) ?? 'null')
    return ctx ? { ...claims, ...ctx } : claims
  } catch { return null }
}


// ── Authenticated fetch to ficium-auth ───────────────────────
// Used for endpoints that require a valid access token (e.g. force-change-password).
export async function ficiumAuthFetch(path: string, init: RequestInit = {}): Promise<unknown> {
  const token = await getValidAccessToken()
  if (!token) throw new Error('Not authenticated')
  const res = await fetch(`${AUTH_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      ...(init.headers ?? {}),
    },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data?.detail ?? data?.message ?? `HTTP ${res.status}`)
  return data
}
