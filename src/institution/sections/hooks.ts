import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { portalApi } from '@/shared/lib/portalApi'
import { useModuleAccess } from '@/shared/hooks/useModuleAccess'
import type { Mine, RequestDetail, Results, SetUp } from './lib/sections'

export const SECTIONS_KEY = ['sections'] as const
const URL = '/institution/sections'

/** My sections and who is away. `on` is false for a bank without sections, and with an older API. */
export function useMySections(): Mine {
  const { data } = useQuery({ queryKey: [...SECTIONS_KEY, 'mine'], queryFn: () => portalApi.get<Mine>(`${URL}/mine`), staleTime: 60_000, retry: false })
  return data ?? { on: false, me: null, sections: [] }
}

export const useRequestSection = (id: string) => useQuery({
  queryKey: [...SECTIONS_KEY, 'request', id], retry: false,
  queryFn: () => portalApi.get<RequestDetail>(`${URL}/requests/${id}`),
})

export const useResults = (days: number, enabled: boolean) => useQuery({
  queryKey: [...SECTIONS_KEY, 'results', days], enabled, queryFn: () => portalApi.get<Results>(`${URL}/results?days=${days}`),
})

export interface Step { what: 'take' | 'give' | 'put_back' | 'move'; member_id?: string; section?: string; reason?: string }
/** After a step the person may no longer see the request, so every list is read again. */
export function useStep(id: string) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: (s: Step) => portalApi.post(`${URL}/requests/${id}`, s), onSuccess: () => qc.invalidateQueries() })
}

export function useAway() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (b: { member_id?: string; away: boolean; until?: string | null; pass_on?: boolean }) => portalApi.put<{ passed_on: number }>(`${URL}/away`, b),
    onSuccess: () => qc.invalidateQueries(),
  })
}

export const useSetUp = (enabled = true) =>
  useQuery({ queryKey: [...SECTIONS_KEY, 'set-up'], enabled, queryFn: () => portalApi.get<SetUp>(URL) })

/** The sections a rule can name now. None for a bank without the add-on. */
export function useSectionChoices(): { key: string; name: string }[] {
  const { data } = useSetUp(useModuleAccess('inst:sections').allowed)
  return data?.live?.policy.sections ?? []
}
