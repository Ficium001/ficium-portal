import { useQuery } from '@tanstack/react-query'
import { portalApi } from '@/shared/lib/portalApi'

/** What somebody does in a department: the work, checking it, leading it, or only looking. */
export type Role = 'works' | 'checks' | 'head' | 'looks'

/** What the signed-in person opens, and the departments it comes from (portal-api /members/my-access). */
export interface MyAccess {
  member_id:   string
  is_admin:    boolean
  /** 'viewer' only looks: every change is refused by the API. */
  member_role: string
  modules:     string[]
  /** null: every product of the bank. */
  products:    string[] | null
  departments: { key: string; name: string; role: Role }[]
}

export const useMyAccess = () =>
  useQuery({ queryKey: ['my-access'], queryFn: () => portalApi.get<MyAccess | null>('/members/my-access'), staleTime: 2 * 60_000 })

/** An administrator of the bank. The API and the database ask it again. */
export const useIsAdmin = (): boolean => useMyAccess().data?.is_admin ?? false
