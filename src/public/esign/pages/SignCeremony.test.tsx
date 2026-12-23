/** Signing: read, confirm it's you, sign — in that order — and a clear end for every way it can close. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SignCeremony from './SignCeremony'

const DOC = { title: 'Facility letter', party: 'borrower', display_name: 'Asha Ramdin', signer_status: 'viewed', envelope_status: 'sent', expires_at: '2027-01-10T10:00:00Z', document_url: 'https://files.test/doc.pdf', otp_verified: false }
const calls: string[] = []
let replies: Record<string, { status?: number; body: unknown }>
const tab = { opener: {} as unknown, location: { href: '' }, close: vi.fn() }
let root: Root, host: HTMLDivElement
const settle = () => act(async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0)) })
async function open() {
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
  act(() => root.render(<MemoryRouter initialEntries={['/sign/tok']}><Routes><Route path="/sign/:token" element={<SignCeremony />} /></Routes></MemoryRouter>))
  await settle()
}
const button = (t: string) => [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(t)) as HTMLButtonElement | undefined
const press = async (t: string) => { act(() => button(t)!.click()); await settle() }
const type = (el: HTMLInputElement | HTMLTextAreaElement, v: string) => act(() => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true }))
})
beforeEach(() => {
  calls.length = 0; tab.location.href = ''; tab.close.mockReset()
  replies = { 'GET ': { body: DOC }, 'POST /otp': { body: { ok: true } }, 'POST /otp/verify': { body: { ok: true } }, 'POST /sign': { body: { envelope_status: 'partially_signed' } }, 'POST /decline': { body: { ok: true } } }
  vi.stubGlobal('open', () => tab)
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${url.split('/tok')[1] ?? ''}`; calls.push(key)
    const r = replies[key]!; const status = r.status ?? 200
    return { ok: status < 400, status, json: async () => r.body }
  })
})
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals() })

describe('signing a document', () => {
  it('goes one step at a time, and cannot sign without agreeing', async () => {
    await open()
    expect(button('Email me a code')).toBeUndefined(); expect(button('Sign as')).toBeUndefined()
    await press('Open the document')
    expect(tab.location.href).toBe(DOC.document_url); expect(tab.opener).toBeNull()
    await press('Email me a code')
    expect(button('Confirm')!.disabled).toBe(true)
    type(host.querySelector('input')!, '12a3456'); await press('Confirm')
    expect(button('Sign as Asha Ramdin')!.disabled).toBe(true)
    act(() => host.querySelector<HTMLInputElement>('input[type=checkbox]')!.click())
    await press('Sign as Asha Ramdin')
    expect(host.textContent).toContain('You’ve signed')
    expect(calls).toEqual(['GET ', 'POST /otp', 'POST /otp/verify', 'POST /sign'])
  })
  it('explains a wrong code and lets them try again', async () => {
    replies['POST /otp/verify'] = { status: 401, body: { detail: 'Invalid or expired code.' } }
    await open(); await press('Open the document'); await press('Email me a code')
    type(host.querySelector('input')!, '000000'); await press('Confirm')
    expect(host.querySelector('[role=alert]')?.textContent).toContain('wrong or has expired')
    expect(button('Confirm')!.disabled).toBe(false)
  })
  it('someone already confirmed still has to open the document before signing', async () => {
    replies['GET '] = { body: { ...DOC, otp_verified: true } }
    await open(); expect(button('Sign as')).toBeUndefined()
    await press('Open the document'); expect(button('Sign as')).toBeTruthy()
  })
  it('declines only with a reason', async () => {
    await open(); await press('I don’t want to sign')
    expect(button('Decline to sign')!.disabled).toBe(true)
    type(host.querySelector('textarea')!, 'Wrong amount'); await press('Decline to sign')
    expect(host.textContent).toContain('No signature was recorded')
  })
  it.each([[410, 'Envelope is voided.', 'The sender cancelled'], [410, 'Envelope is expired.', 'time to sign has passed'], [410, 'Envelope is declined.', 'was declined'], [404, 'x', 'This link doesn’t work'], [500, 'x', 'could not be loaded']])('%i %s', async (status, detail, says) => {
    replies['GET '] = { status, body: { detail } }
    await open(); expect(host.textContent).toContain(says); expect(host.textContent).not.toContain('Envelope')
  })
})
