/** Institution — configuration: profile, compliance documents, and the bank's own systems (Developers). */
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
      { tab: 'developers', group: 'developers', label: 'API overview', iconKey: 'Activity', about: 'Are your systems’ calls working, and what to do about those that fail.', words: 'api integration monitor usage graph errors alert latency' },
      { tab: 'api-calls', group: 'developers', label: 'API calls', iconKey: 'ListTree', about: 'Every call your systems made, and why one failed.', words: 'log request id error debug history' },
      { tab: 'events', group: 'developers', label: 'Events', iconKey: 'Send', about: 'Everything we told your systems, and what they answered.', words: 'webhook delivery log payload retry send again' },
      { tab: 'api-keys', group: 'developers', label: 'API keys', iconKey: 'KeyRound', about: 'Let your own systems read requests, place bids and update deals.', words: 'developer token core banking' },
      { tab: 'webhooks', group: 'developers', label: 'Webhooks', iconKey: 'Webhook', about: 'Be told in your system when something happens here.', words: 'endpoint signing secret' },
      { tab: 'test-requests', group: 'developers', label: 'Test requests', iconKey: 'FlaskConical', about: 'Try your set-up from the request to the booking, without a client.', words: 'sandbox simulate demo trial training dummy' },
      { tab: 'on-premise', group: 'developers', label: 'On-premise', iconKey: 'Database', only: 'on_prem', about: 'Connect the database of your own that your clients’ details are kept in.', words: 'connector oracle postgresql sql server mysql own data centre fingerprint' },
    ],
  }],
}
