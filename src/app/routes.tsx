/**
 * @module app/routes
 * @description
 *   Single portal router. One shell, one route guard, flat paths.
 *   All user types (admin, institution) use the same PortalShell.
 *   Nav items are filtered from MODULE_CATALOGUE by group permissions.
 *
 *   / or /login  →  UnifiedLogin  →  detects user type  →  /dashboard
 *
 * @owner Ficium Engineering
 */

import { lazy, Suspense, Component } from 'react'
import type { ReactNode, ErrorInfo } from 'react'
import { createBrowserRouter, Navigate } from 'react-router-dom'
import { ROUTES } from './registry'
import { PageFailed, PageNotFound } from '../shared/pages/Problem'

// ─── Auth / shared ────────────────────────────────────────────
const UnifiedLogin          = lazy(() => import('../shared/pages/UnifiedLogin'))
const PortalRoute           = lazy(() => import('../shared/components/PortalRoute'))
const PortalShell           = lazy(() => import('../shared/components/PortalShell'))

// ─── Registration / onboarding ────────────────────────────────
const InstitutionOnboarding = lazy(() => import('../institution/auth/pages/InstitutionOnboarding'))

// ─── Dashboard ────────────────────────────────────────────────
// Institution users get their dashboard via the /dashboard route; Ficium staff
// (user_type admin) see a notice that platform admin moved to the Portal Admin
// site. Resolved by a thin DashboardRouter component below.
const InstitutionDashboard  = lazy(() => import('../institution/dashboard/pages/InstitutionDashboard'))

// ─── Institution pages ────────────────────────────────────────
const SignCeremony           = lazy(() => import('../public/esign/pages/SignCeremony'))


// ─────────────────────────────────────────────────────────────
// Infrastructure
// ─────────────────────────────────────────────────────────────

function PageLoader() {
  return (
    <div className='min-h-[60vh] bg-white flex items-center justify-center'>
      <div className='w-7 h-8 rounded-full border-2 border-ficium border-t-transparent animate-spin' aria-label='Loading' />
    </div>
  )
}

class ChunkErrorBoundary extends Component<
  { children: ReactNode },
  { errored: boolean }
> {
  state = { errored: false }
  static getDerivedStateFromError() { return { errored: true } }
  componentDidCatch(err: Error, _info: ErrorInfo) {
    const isChunk =
      err.message.includes('Failed to fetch dynamically imported module') ||
      err.message.includes('Importing a module script failed') ||
      err.name === 'ChunkLoadError'
    if (isChunk && !sessionStorage.getItem('chunk_reload')) {
      sessionStorage.setItem('chunk_reload', '1')
      window.location.reload()
    }
  }
  render() {
    if (this.state.errored) {
      return (
        <div className='min-h-screen bg-white flex flex-col items-center justify-center gap-4 px-6 text-center'>
          <p className='text-ink font-semibold'>Something went wrong loading this page.</p>
          <button onClick={() => { sessionStorage.removeItem('chunk_reload'); window.location.reload() }}
            className='px-4 py-2 bg-ficium text-white rounded-xl text-sm font-semibold'>
            Reload
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

function S({ children }: { children: ReactNode }) {
  return (
    <ChunkErrorBoundary>
      <Suspense fallback={<PageLoader />}>{children}</Suspense>
    </ChunkErrorBoundary>
  )
}

// ─── Dashboard router — resolves correct dashboard by user type
import { useMyGroup } from '@/shared/hooks/useMyGroup'
import { useModuleAccess } from '@/shared/hooks/useModuleAccess'

function DashboardRouter() {
  const { data: myGroup, isLoading } = useMyGroup()
  if (isLoading) return <PageLoader />
  if (myGroup?.user_type === 'admin') return <AdminMoved />
  return <S><InstitutionDashboard /></S>
}

// Ficium staff administer the platform on the Portal Admin site now; the old
// admin pages here were retired with portal-api's /admin/* routes.
function AdminMoved() {
  return (
    <div className='mx-auto max-w-lg p-8 text-center'>
      <h1 className='font-display text-[24px] font-bold'>Platform admin has moved</h1>
      <p className='mt-3 text-[14px] text-muted'>
        Ficium staff now manage banks, compliance and audit on the Ficium Portal Admin site,
        with two-factor sign-in and four-eyes approval.
      </p>
    </div>
  )
}

// ─── Route-level module permission guard ──────────────────────
// Checks that the user's group includes the required module key.
// If not, redirects to /dashboard silently.

function RequireModule({ moduleKey, children }: { moduleKey: string; children: ReactNode }) {
  // Same rule as useModuleAccess (RBAC + pricing entitlement); this wrapper
  // just chooses the route-level response — redirect rather than hide.
  const { allowed, isLoading } = useModuleAccess(moduleKey)
  if (isLoading) return <PageLoader />
  if (!allowed) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}

// ─────────────────────────────────────────────────────────────
// Router
// ─────────────────────────────────────────────────────────────

export const router = createBrowserRouter([{
  errorElement: <PageFailed />,
  children: [
    // ── Public ────────────────────────────────────────────────
    { path: '/',        element: <S><UnifiedLogin /></S> },
    { path: '/login',   element: <S><UnifiedLogin /></S> },
    // The portal is restrictive: sign-in for provisioned institutions only. Applying is a
    // public form on the borrower site; after a contract the administrator is invited by email.
    { path: '/register',        element: <Navigate to='/login' replace /> },
    { path: '/request-access',  element: <Navigate to='/login' replace /> },
    // The old waiting page: banks now use the portal before go-live (portal-api db/086).
    { path: '/pending',    element: <Navigate to="/dashboard" replace /> },
    { path: '/onboarding', element: <S><InstitutionOnboarding /></S> },
    { path: '/sign/:token', element: <S><SignCeremony /></S> },

    // ── Protected — one shell for all user types ───────────────
    {
      element: <S><PortalRoute /></S>,
      children: [
        {
          element: <S><PortalShell /></S>,
          children: [
            // Shared entry point — resolves to correct dashboard
            { path: '/dashboard',    element: <DashboardRouter />               },

            // Institution pages — contributed by modules (app/registry)
            ...ROUTES.map(({ path, moduleKey, element }) => ({
              path,
              element: moduleKey
                ? <RequireModule moduleKey={moduleKey}><S>{element}</S></RequireModule>
                : <S>{element}</S>,
            })),
          ],
        },
      ],
    },

    { path: '*', element: <PageNotFound /> },
  ],
}])
