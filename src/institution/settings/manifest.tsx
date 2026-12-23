/** Institution — configuration: profile, compliance documents, API keys, webhooks. */
import { lazy } from 'react'
import type { ModuleManifest } from '@/app/registry/types'

const InstitutionSettings = lazy(() => import('./pages/InstitutionSettings'))

export const settingsModule: ModuleManifest = {
  id: 'settings',
  stage: 'configuration',
  setupSections: [{
    key: 'institution', label: 'Bank profile', moduleKey: 'inst:settings', order: 55, group: 'bank', iconKey: 'Building2',
    about: 'Your bank’s details on Ficium, and when clients may be contacted.', words: 'institution settings contact regulator',
    element: <InstitutionSettings />,
    pages: [
      { tab: 'documents', group: 'bank', label: 'Compliance documents', iconKey: 'FolderCheck', about: 'The documents Ficium must approve before you can bid.', words: 'licence kyc upload expiry' },
      { tab: 'plan', group: 'bank', label: 'Plan and usage', iconKey: 'CreditCard', about: 'The modules in your plan and how much you used them.', words: 'billing licence modules' },
      { tab: 'api-keys', group: 'integrations', label: 'API keys', iconKey: 'KeyRound', about: 'Let your own systems read requests, place bids and update deals.', words: 'developer token core banking' },
      { tab: 'api-calls', group: 'integrations', label: 'API calls', iconKey: 'ListTree', about: 'Every call your systems made, and why one failed.', words: 'log request id error debug history' },
      { tab: 'webhooks', group: 'integrations', label: 'Webhooks', iconKey: 'Webhook', about: 'Be told in your system when something happens here.', words: 'events endpoint signing secret delivery log' },
    ],
  }],
}
