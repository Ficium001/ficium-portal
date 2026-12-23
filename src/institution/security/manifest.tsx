/** Security — the bank's own sign-in rules (ADR 0009): Setup › Security. */
import { lazy } from 'react'
import type { ModuleManifest } from '@/app/registry/types'

const SecuritySettings = lazy(() => import('./pages/SecuritySettings'))

export const securityModule: ModuleManifest = {
  id: 'security',
  stage: 'configuration',
  setupSections: [{ key: 'security', label: 'Sign-in security', moduleKey: 'inst:settings', order: 52, group: 'people', iconKey: 'LockKeyhole', element: <SecuritySettings />,
    about: 'Password rules, second factor, lockout and time limits for your staff.', words: 'password otp passkey idle session' }],
}
