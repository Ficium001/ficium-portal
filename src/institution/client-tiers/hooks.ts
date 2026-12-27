import { useQuery } from '@tanstack/react-query'
import { portalApi } from '@/shared/lib/portalApi'
import type { TiersState } from './lib/tiers'

export const TIERS_KEY = ['client-tiers'] as const

export const useClientTiers = () =>
  useQuery({ queryKey: TIERS_KEY, queryFn: () => portalApi.get<TiersState>('/institution/client-tiers'), staleTime: 60_000 })

const FICIUM = ['A', 'B', 'C', 'D'].map((code) => ({ code, label: code }))

/** The tiers a rule can name now: the bank's own with their names, otherwise Ficium's letters. */
export function useTierChoices(): { code: string; label: string }[] {
  const { data } = useClientTiers()
  return data?.live ? data.live.policy.tiers.map((t) => ({ code: t.code, label: `${t.code}, ${t.name}` })) : FICIUM
}
