/**
 * Four-eyes switches (Setup › Controls).
 * Switching on applies at once; switching off goes to a second admin. Several controls
 * can be switched off in one request (one approval), and all switched on at once.
 * The database enforces every rule; these hooks only call it.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { portalApi } from '@/shared/lib/portalApi'
import type { FourEyesControl } from '../types'

const CTRLQK = { all: ['controls', 'four-eyes'] as const }

export function useFourEyesControls() {
  return useQuery<FourEyesControl[]>({
    queryKey: CTRLQK.all,
    queryFn:  () => portalApi.get<FourEyesControl[]>('/controls/four-eyes'),
    staleTime: 30_000,
  })
}

export function useSetFourEyes() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ category, on }: { category: string; on: boolean }) =>
      portalApi.post<{ status?: string }>(
        `/controls/four-eyes/${encodeURIComponent(category)}/${on ? 'enable' : 'disable'}`, {}),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: CTRLQK.all })
      qc.invalidateQueries({ queryKey: ['pending-actions'] })
    },
  })
}

function useInvalidateControls() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: CTRLQK.all })
    qc.invalidateQueries({ queryKey: ['pending-actions'] })
  }
}

/** Every control on, straight away. */
export function useEnableAllFourEyes() {
  const inv = useInvalidateControls()
  return useMutation({
    mutationFn: () => portalApi.post<{ enabled: string[] }>('/controls/four-eyes/enable-all', {}),
    onSettled: inv,
  })
}

/** One request, approved once by a second admin, that switches several controls off. */
export function useDisableManyFourEyes() {
  const inv = useInvalidateControls()
  return useMutation({
    mutationFn: (categories: string[]) =>
      portalApi.post<{ status: string; action_id: string | null }>('/controls/four-eyes/disable', { categories }),
    onSettled: inv,
  })
}
