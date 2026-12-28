/**
 * Booking — fulfilment's last step: the loan is booked in the bank's core
 * banking system. Adds a Booking tab to every deal.
 */
import type { ModuleManifest } from '@/app/registry/types'
import { BookingPanel } from './components/BookingPanel'

export const bookingModule: ModuleManifest = {
  id: 'booking',
  stage: 'fulfilment',
  dealTabs: [{
    key: 'booking', label: 'Booking', moduleKey: 'inst:booking', order: 50,
    render: (deal) => <BookingPanel deal={deal} />,
  }],
}
