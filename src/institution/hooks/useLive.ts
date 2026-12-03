/**
 * Is this bank live? Approved by Ficium and not suspended (portal-api db/086).
 * Before that the whole portal is open for setting up; only the marketplace is
 * closed. `undefined` while loading, so callers don't flash the wrong state.
 */
import { useMyInstitution } from './useInstitution'

export function useLive(): { live: boolean | undefined; name?: string } {
  const { data, isLoading } = useMyInstitution()
  if (isLoading || !data) return { live: undefined }
  return { live: !!data.approved && !data.suspended_at, name: data.name }
}
