/**
 * Before Ficium approves a bank, the portal is open for setting up and the
 * marketplace is closed (portal-api db/086): the banner says so on every page.
 */
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'

let inst: { approved: boolean; suspended_at?: string; name: string } | undefined
let loading = false
vi.mock('@/institution/hooks/useInstitution', () => ({
  useMyInstitution: () => ({ data: inst, isLoading: loading }),
}))

import NotLiveBanner, { NotLiveNotice } from './NotLiveBanner'
import { useLive } from '@/institution/hooks/useLive'

const html = (el: React.ReactElement) => renderToStaticMarkup(<MemoryRouter>{el}</MemoryRouter>)
function Probe() { return <span>{String(useLive().live)}</span> }

describe('Not live yet', () => {
  beforeEach(() => { inst = undefined; loading = false })

  it('a bank Ficium has not approved sees the banner, with the way to its documents', () => {
    inst = { approved: false, name: 'ABSA (MAURITIUS)' }
    const h = html(<NotLiveBanner />)
    expect(h).toContain('Your bank is not live yet.')
    expect(h).toContain('href="/onboarding"')
  })

  it('a live bank sees nothing', () => {
    inst = { approved: true, name: 'ABSA (MAURITIUS)' }
    expect(html(<NotLiveBanner />)).toBe('')
  })

  it('nothing flashes while loading', () => {
    loading = true
    expect(html(<NotLiveBanner />)).toBe('')
    expect(html(<Probe />)).toContain('undefined')
  })

  it('a suspended bank is not live', () => {
    inst = { approved: true, suspended_at: '2026-12-03T10:00:00Z', name: 'X' }
    expect(html(<Probe />)).toContain('false')
  })

  it('the marketplace explains why it is closed', () => {
    expect(html(<NotLiveNotice />)).toContain('The marketplace opens when your bank is live')
  })
})
