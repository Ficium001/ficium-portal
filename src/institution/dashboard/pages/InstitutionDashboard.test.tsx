/**
 * The hero follows the bank's live state, from the same source as the "not live yet"
 * banner, so the two never contradict each other.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { vi, describe, it, expect, afterEach } from 'vitest'

const live = vi.hoisted(() => ({ value: true as boolean | undefined }))
vi.mock('@/institution/hooks/useLive', () => ({ useLive: () => ({ live: live.value }) }))
vi.mock('@/institution/hooks/useInstitution', async (orig) => {
  const real = await orig<Record<string, unknown>>()
  const hooks: Record<string, unknown> = {}
  for (const k of Object.keys(real)) {
    hooks[k] = typeof real[k] === 'function' && k.startsWith('use')
      ? () => ({ data: k === 'useMyInstitution' ? { name: 'ZZ Bank' } : [], isLoading: false })
      : real[k]
  }
  return hooks
})
vi.mock('@/shared/lib/ficiumAuth', () => ({ getTokenPayload: () => ({ display_name: 'Asha Ramdin' }) }))

import InstitutionDashboard from './InstitutionDashboard'

let root: Root
let host: HTMLDivElement
async function render() {
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
  await act(async () => { root.render(<MemoryRouter><InstitutionDashboard /></MemoryRouter>) })
  return host.textContent ?? ''
}
afterEach(() => { act(() => root.unmount()); host.remove() })

describe('dashboard hero', () => {
  it('a live bank: marketplace live, browse requests, greets the signed-in person', async () => {
    live.value = true
    const t = await render()
    expect(t).toContain('MARKETPLACE LIVE')
    expect(t).toContain('Browse requests')
    expect(t).toContain('Asha.')
  })

  it('a bank that is not live never says the marketplace is live', async () => {
    live.value = false
    const t = await render()
    expect(t).not.toContain('MARKETPLACE LIVE')
    expect(t).toContain('SETTING UP')
    expect(t).toContain('almost ready')
    expect(t).toContain('Upload compliance documents')
    expect(t).not.toContain('Browse requests')
  })

  it('while loading it claims neither', async () => {
    live.value = undefined
    const t = await render()
    expect(t).not.toContain('MARKETPLACE LIVE')
    expect(t).not.toContain('SETTING UP')
  })
})
