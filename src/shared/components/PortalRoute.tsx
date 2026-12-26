import { useCallback, useEffect, useState } from "react"
import { Navigate, Outlet, useLocation } from "react-router-dom"
import { getTokenPayload, getValidAccessToken, signOut, SIGNED_OUT } from "@/shared/lib/ficiumAuth"
import { portalApi, PortalApiError } from "@/shared/lib/portalApi"
import { Unreachable } from "@/shared/pages/Problem"

// Shape returned by GET /institutions/me
interface MeResponse {
  user_type:          "admin" | "institution"
  institution_id:     string | null
  approved:           boolean
  suspended_at:       string | null
  suspension_reason:  string | null
}

type State = "loading" | "ok" | "unauthed" | "no_access" | "suspended" | "unreachable"

// Module-level cache — survives re-renders and route changes for the session.
// Keyed by the JWT sub so a new login always re-checks.
let _cachedSub: string | null = null
let _cachedState: State | null = null
let _cachedSuspendReason = ""

function clearCache() {
  _cachedSub = null
  _cachedState = null
  _cachedSuspendReason = ""
}

function Spinner() {
  return (
    <div className="min-h-screen bg-white flex items-center justify-center">
      <div className="text-center">
        <div className="w-8 h-8 border-2 border-ficium border-t-transparent rounded-full animate-spin mx-auto mb-3" aria-label="Loading" />
        <p className="text-[13px] text-muted font-mono">Loading portal…</p>
      </div>
    </div>
  )
}

/** Who is signed in and what their bank may do. Throws when nobody can say. */
async function check(): Promise<{ state: State; reason?: string }> {
  if (!(await getValidAccessToken())) return { state: "unauthed" }
  const role = getTokenPayload()?.user_role
  if (role === "admin" || role === "super_admin") return { state: "ok" }
  try {
    const me = await portalApi.get<MeResponse>("/institutions/me")
    if (me.user_type === "admin") return { state: "ok" }
    if (!me.institution_id) return { state: "no_access" }
    if (me.suspended_at) return { state: "suspended", reason: me.suspension_reason ?? "" }
    // Not approved yet: the whole portal is open for setting up; the marketplace stays
    // closed (portal-api db/086) and NotLiveBanner says so on every page.
    return { state: "ok" }
  } catch (err) {
    if (err instanceof PortalApiError && err.status === 401) return { state: "unauthed" }
    if (err instanceof PortalApiError && err.status === 403) return { state: "no_access" }
    throw err
  }
}

export default function PortalRoute() {
  const location   = useLocation()
  const [state, setState]                 = useState<State>(() => _cachedState ?? "loading")
  const [suspendReason, setSuspendReason] = useState(_cachedSuspendReason)
  const [attempt, setAttempt]             = useState(0)
  const again = useCallback(() => { setState("loading"); setAttempt((n) => n + 1) }, [])

  // Once per sign-in, not on every route change.
  useEffect(() => {
    const sub = (getTokenPayload()?.sub as string | undefined) ?? null
    if (_cachedState && _cachedSub === sub) { setState(_cachedState); setSuspendReason(_cachedSuspendReason); return }
    clearCache()
    let cancelled = false
    check().then(async ({ state: found, reason = "" }) => {
      if (cancelled) return
      if (found === "ok" || found === "suspended") {
        _cachedSub = (getTokenPayload()?.sub as string | undefined) ?? null
        _cachedState = found
        _cachedSuspendReason = reason
      }
      // Without the session the sign-in page would send them straight back here.
      if (found === "no_access") await signOut(true)
      if (cancelled) return
      setSuspendReason(reason)
      setState(found)
    }, () => { if (!cancelled) setState("unreachable") })
    return () => { cancelled = true }
  }, [attempt])

  // The session ended while somebody was working: to the sign-in page, and back here afterwards.
  useEffect(() => {
    const on = () => { clearCache(); setState((s) => (s === "ok" ? "unauthed" : s)) }
    window.addEventListener(SIGNED_OUT, on)
    return () => window.removeEventListener(SIGNED_OUT, on)
  }, [])

  if (state === "loading")     return <Spinner />
  if (state === "unreachable") return <Unreachable onRetry={again} />
  if (state === "unauthed")    return <Navigate to="/login" state={{ from: location }} replace />
  if (state === "no_access")   return <Navigate to="/login?error=no_access" replace />

  if (state === "suspended") return (
    <div className="min-h-screen bg-white flex items-center justify-center p-6">
      <div className="bg-white border border-red-200 rounded-2xl p-8 max-w-sm text-center shadow-card">
        <div className="text-4xl mb-4">⊘</div>
        <h2 className="font-display font-bold text-[18px] text-red-600 mb-2">Institution suspended</h2>
        <p className="text-[13px] text-muted">
          {suspendReason || "Your institution has been suspended. Contact support@ficium.mu"}
        </p>
      </div>
    </div>
  )

  return <Outlet />
}
