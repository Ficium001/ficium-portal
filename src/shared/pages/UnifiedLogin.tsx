/**
 * @page UnifiedLogin
 * @route / and /login
 * @access public
 * @description
 *   Single entry point for all portal users — institution analysts,
 *   institution admins, and Ficium internal admins.
 *
 *   Auth flow (Keycloak through this site's Worker, ADR 0008):
 *     1. Sign in → /auth/login → Keycloak (password + authenticator code)
 *     2. Back here with a session; GET /institutions/me (portal-api) resolves
 *        admin vs institution
 *     3. Route accordingly; unprovisioned users are signed out with an error
 *
 *   The user never chooses their portal type. The system detects it.
 *   One URL: portal.ficium.net
 *
 * @owner Ficium Engineering
 */

import { useState, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import {
  getTokenPayload, getValidAccessToken, signOut as ficiumSignOut, startSignIn,
} from '@/shared/lib/ficiumAuth'
import FiciumLogo from '@/shared/ui/FiciumLogo'

// ─────────────────────────────────────────────────────────────────────────────
// User type detection — from the verified JWT payload (no network) with a
// portal-api fallback for the institution status gate.
// ─────────────────────────────────────────────────────────────────────────────

type UserType = 'admin' | 'institution' | 'unknown'

async function detectUserType(): Promise<UserType> {
  // Trust the JWT payload entirely — zero network call on redirect.
  // Bank, role and name come from portal-api /session, cached at sign-in
  // and is authoritative for routing. The portal-api enforces real
  // permissions on every protected endpoint anyway.
  const payload = getTokenPayload()
  const role = payload?.user_role as string | undefined
  // Ficium internal admins
  if (role === 'admin' || role === 'super_admin') return 'admin'
  // Institution users: all institution_* roles route to institution portal
  if (role?.startsWith('institution_')) return 'institution'
  // Fallback: any token with an institution_id is an institution user
  if (payload?.institution_id) return 'institution'
  return 'unknown'
}

// ─────────────────────────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────────────────────────

// Why somebody is back here, on /login?error=…: from the Worker after a Keycloak sign-in, or from PortalRoute (no_access).
const SIGNIN_ERRORS: Record<string, string> = {
  signin_cancelled:   'Sign-in was cancelled.',
  signin_expired:     'Your sign-in took too long or was interrupted. Please try again.',
  signin_failed:      'Sign-in could not be completed. Please try again.',
  signin_unavailable: 'The sign-in service is unavailable. Please try again shortly.',
  mfa_required:       'Sign-in needs the code from your authenticator app. Please try again.',
  no_access:          'Your account has not been provisioned for portal access. Contact your administrator.',
}

export default function UnifiedLogin() {
  const navigate  = useNavigate()
  const location  = useLocation()
  const from      = (location.state as { from?: Location })?.from?.pathname

  const [loading,      setLoading]     = useState(false)
  const [error,        setError]       = useState<string | null>(
    () => SIGNIN_ERRORS[new URLSearchParams(location.search).get('error') ?? ''] ?? null,
  )
  // If already signed in, detect and redirect.
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    if (params.get('signedout') === '1' || params.get('error') === 'no_access') return

    // The Worker's cookie may hold a session even with nothing in this tab.
    let cancelled = false
    getValidAccessToken().then(async token => {
      if (!token || cancelled) return
      const userType = await detectUserType()
      if (cancelled) return
      if (userType === 'admin' || userType === 'institution') {
        navigate(from ?? '/dashboard', { replace: true })
      } else {
        await ficiumSignOut()
        if (!cancelled) setError(SIGNIN_ERRORS.no_access!)
      }
    }).catch(() => { if (!cancelled) setError(SIGNIN_ERRORS.signin_unavailable!) })
    return () => { cancelled = true }
  }, [navigate, from, location.search])

  return (
    <main className="min-h-dvh grid lg:grid-cols-2 bg-white">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <div className="my-auto w-full max-w-[380px] mx-auto">
          <p className="flex items-center gap-3 mb-10">
            <FiciumLogo heightPx={26} className="-ml-3.5 -mr-1.5" />
            <span className="leading-tight">
              <span className="block font-display font-bold text-[19px] text-ink">Ficium</span>
              <span className="block text-[13px] text-muted">Bank portal</span>
            </span>
          </p>
          <h1 className="font-display text-[32px] font-bold text-ink">Sign in to your bank’s portal</h1>
          <p className="text-[15px] text-muted mt-3">You’ll need your password and your second factor.</p>
          {error && <p role="alert" className="mt-5 text-[14px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">{error}</p>}
          <button type="button" disabled={loading} onClick={() => { setLoading(true); startSignIn(from ?? '/dashboard') }}
            className="mt-7 w-full h-12 rounded-lg bg-ficium hover:bg-ficium-deep text-white font-semibold text-[15.5px] transition-colors disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ficium">
            {loading ? 'Opening sign-in…' : 'Sign in'}
          </button>
          <p className="text-[13.5px] text-muted mt-6">
            New here? Your bank’s administrator invites you by email. If the email has expired, ask them to send it again.
          </p>
        </div>
        <p className="text-[13px] text-muted text-center lg:text-left">© {new Date().getFullYear()} Ficium Ltd</p>
      </div>
      <div className="hidden lg:block relative overflow-hidden m-3.5 rounded-[20px]" aria-hidden
        style={{ background: 'linear-gradient(150deg,#3536dc 0%,#356ef4 48%,#8231ec 100%)' }}>
        <FiciumLogo mono size={1000} className="absolute top-[22%] -left-[8%] text-white opacity-20" />
      </div>
    </main>
  )
}
