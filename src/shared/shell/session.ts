/** Session and connection state for the shell. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { API_URL } from '@/shared/lib/portalApi'
import { getTokenPayload, hasSession } from '@/shared/lib/ficiumAuth'
import { idleTimes } from '@/shared/lib/idle'

/** Signs an idle person out, with a warning first. The times are the bank’s own (Setup, Sign-in security). */
export function useSessionGuard(onSignOut: () => void) {
  const [idleWarning, setIdleWarning] = useState(false)
  const lastActivity = useRef(Date.now())
  const reset = useCallback(() => { lastActivity.current = Date.now(); setIdleWarning(false) }, [])
  useEffect(() => {
    const { warnMs, logoutMs } = idleTimes(getTokenPayload()?.idle_timeout_minutes)
    const events = ['mousemove', 'keydown', 'pointerdown', 'scroll']
    events.forEach(e => window.addEventListener(e, reset, { passive: true }))
    const tick = setInterval(() => {
      const idle = Date.now() - lastActivity.current
      if (idle >= logoutMs) onSignOut()
      else if (idle >= warnMs) setIdleWarning(true)
      else setIdleWarning(false)
    }, 10_000)
    return () => { events.forEach(e => window.removeEventListener(e, reset)); clearInterval(tick) }
  }, [onSignOut, reset])
  return { idleWarning, reset }
}

export type ConnStatus = 'connected' | 'reconnecting' | 'offline'

/**
 * Whether the portal can actually reach Ficium. Polls portal-api /health
 * (unauthenticated, cheap) every 30 s, and immediately on the browser's
 * online/offline events.
 *   connected:    the API answered
 *   reconnecting: one miss (transient), or no session yet
 *   offline:      two misses in a row
 * The previous version only read navigator.onLine, which some managed
 * networks/proxies report as false while traffic flows, so a working portal
 * showed "Offline" (2026-10-23).
 */
export function useConnStatus(): ConnStatus {
  const [status, setStatus] = useState<ConnStatus>('connected')
  useEffect(() => {
    let stale = false
    let misses = 0
    const check = async () => {
      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), 8_000)
      try {
        const res = await fetch(`${API_URL}/health`, { cache: 'no-store', signal: ctrl.signal })
        if (!res.ok) throw new Error(String(res.status))
        misses = 0
        if (!stale) setStatus(hasSession() ? 'connected' : 'reconnecting')
      } catch {
        misses += 1
        if (!stale) setStatus(misses >= 2 ? 'offline' : 'reconnecting')
      } finally {
        clearTimeout(timer)
      }
    }
    void check()
    const id = setInterval(check, 30_000)
    const recheck = () => { void check() }
    window.addEventListener('online',  recheck)
    window.addEventListener('offline', recheck)
    return () => {
      stale = true
      clearInterval(id)
      window.removeEventListener('online',  recheck)
      window.removeEventListener('offline', recheck)
    }
  }, [])
  return status
}
