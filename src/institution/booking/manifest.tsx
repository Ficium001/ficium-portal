/**
 * Booking — fulfilment's last step: the loan is booked in the bank's core
 * banking system. Adds a Booking tab and a "Booked" step to every deal.
 */
import type { ModuleManifest } from '@/app/registry/types'
import type { PipelineDetail } from '@/institution/pipeline/types/pipeline'
import { BookingPanel } from './components/BookingPanel'
import { useBooking } from './hooks/useBooking'

function useBookedStep(deal: PipelineDetail, enabled: boolean) {
  const { data } = useBooking(deal.id, enabled && deal.status === 'completed')
  if (data) return { state: 'done' as const, detail: data.core_reference }
  if (deal.status === 'completed') return { state: 'current' as const, detail: 'Record reference' }
  return { state: 'todo' as const }
}

export const bookingModule: ModuleManifest = {
  id: 'booking',
  stage: 'fulfilment',
  dealSteps: [{
    key: 'booked', label: 'Booked', moduleKey: 'inst:booking', order: 95, tab: 'booking',
    useStep: useBookedStep,
  }],
  dealTabs: [{
    key: 'booking', label: 'Booking', moduleKey: 'inst:booking', order: 50,
    render: (deal) => <BookingPanel deal={deal} />,
  }],
}
