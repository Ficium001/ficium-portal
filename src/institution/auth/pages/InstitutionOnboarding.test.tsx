/** Onboarding: nothing can be sent until every document really arrived, and only while the bank is new. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const s = vi.hoisted(() => ({ stage: 'registered', approved: false, uploaded: false, forbid: false, post: vi.fn() }))
vi.mock('@/shared/lib/portalApi', () => {
  class PortalApiError extends Error { status: number; constructor(status: number, m: string) { super(m); this.status = status } }
  return { PortalApiError, portalApi: {
    get: async (p: string) => {
      if (p === '/institutions/me') return { name: 'ZZ Bank', legal_name: 'ZZ Bank Ltd', onboarding_stage: s.stage, approved: s.approved }
      if (s.forbid) throw new PortalApiError(403, 'no')
      return [{ doc_type_id: 'd1', code: 'lic', label: 'Banking licence', description: null, uploaded: s.uploaded }]
    },
    post: s.post,
  } }
})
import InstitutionOnboarding from './InstitutionOnboarding'

let root: Root, host: HTMLDivElement
const settle = () => act(async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0)) })
async function at(path: string) {
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  act(() => root.render(<QueryClientProvider client={qc}><MemoryRouter initialEntries={[path]}><Routes><Route path="/onboarding" element={<InstitutionOnboarding />} /><Route path="*" element={<p>elsewhere</p>} /></Routes></MemoryRouter></QueryClientProvider>))
  await settle()
}
const h1 = () => host.querySelector('h1')?.textContent
const button = (t: string) => [...host.querySelectorAll('button')].find((b) => b.textContent === t) as HTMLButtonElement
const pick = async (file: File) => {
  const input = host.querySelector<HTMLInputElement>('input[type=file]')!
  Object.defineProperty(input, 'files', { value: [file], configurable: true })
  act(() => { input.dispatchEvent(new Event('change', { bubbles: true })) }); await settle()
}
const type = (label: string, v: string) => act(() => {
  const el = host.querySelector<HTMLInputElement>(`[aria-label="${label}"]`)!
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true }))
})
const pdf = new File(['x'], 'licence.pdf', { type: 'application/pdf' })

beforeEach(() => {
  Object.assign(s, { stage: 'registered', approved: false, uploaded: false, forbid: false }); s.post.mockReset(); sessionStorage.clear()
  s.post.mockImplementation(async (p: string) => {
    if (p === '/documents/upload-url') return { upload_url: 'https://up.test/x', storage_path: 'i/d1/x.pdf' }
    if (p === '/documents') s.uploaded = true
    return {}
  })
  vi.stubGlobal('scrollTo', () => undefined); vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true })))
})
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals() })

describe('onboarding', () => {
  it('an address can’t skip a step that isn’t finished', async () => {
    await at('/onboarding?step=4'); expect(h1()).toBe('Documents'); expect(button('Continue').disabled).toBe(true)
  })
  it('sends a document as soon as it is chosen', async () => {
    await at('/onboarding?step=2'); await pick(pdf)
    expect(s.post).toHaveBeenLastCalledWith('/documents', { doc_type_id: 'd1', storage_path: 'i/d1/x.pdf', file_name: 'licence.pdf', mime_type: 'application/pdf' })
    expect(host.textContent).toContain('licence.pdf received'); expect(button('Continue').disabled).toBe(false)
  })
  it('never records a document whose upload failed, and refuses the wrong kind of file', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false })))
    await at('/onboarding?step=2'); await pick(pdf)
    expect(host.querySelector('[role=alert]')?.textContent).toContain('could not be stored')
    expect(s.post.mock.calls.map(([p]) => p)).not.toContain('/documents')
    s.post.mockClear(); await pick(new File(['x'], 'a.docx', { type: 'application/msword' }))
    expect(host.querySelector('[role=alert]')?.textContent).toContain('PDF, JPG or PNG'); expect(s.post).not.toHaveBeenCalled()
  })
  it('asks for a valid IT contact, then sends exactly what was answered', async () => {
    s.uploaded = true; await at('/onboarding?step=3')
    act(() => button('Continue').click()); expect(host.querySelector('[role=alert]')?.textContent).toContain('name of your IT contact')
    type('IT contact’s name', ' Ravi '); type('IT contact’s email', 'ravi@zz.mu')
    act(() => button('Continue').click()); expect(h1()).toBe('Check and send')
    act(() => button('Send to Ficium').click()); await settle()
    expect(s.post).toHaveBeenCalledWith('/onboarding/submit', { deployment_model: 'saas', integration_mode: 'portal', it_contact_name: 'Ravi', it_contact_email: 'ravi@zz.mu', webhook_url: null, expected_volume: null })
    expect(h1()).toBe('Your application is with Ficium')
  })
  it('a bank that already sent it sees where it stands, not the form again', async () => {
    s.stage = 'commercial_review'; await at('/onboarding'); expect(h1()).toBe('Your application is with Ficium')
  })
  it('later stages go to the portal; someone who isn’t an administrator is told who can do it', async () => {
    s.stage = 'approved'; s.approved = true; await at('/onboarding'); expect(host.textContent).toBe('elsewhere')
    act(() => root.unmount()); host.remove()
    Object.assign(s, { stage: 'registered', approved: false, forbid: true }); await at('/onboarding'); expect(h1()).toContain('Only an administrator')
  })
})
