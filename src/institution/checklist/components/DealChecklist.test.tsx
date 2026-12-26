/** Deal checklist: status, actions by status, notes required, closed deals read-only. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi, describe, it, expect, afterEach } from 'vitest'
import { DealChecklist } from './DealChecklist'
import type { DealDocument } from '../types'

const get = vi.fn()
const post = vi.fn()
vi.mock('@/shared/lib/portalApi', () => ({
  portalApi: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
  PortalApiError: class extends Error {},
}))

const doc = (over: Partial<DealDocument>): DealDocument => ({
  id: 'd1', status: 'required', file_name: null, mime_type: null, file_size: null,
  uploaded_at: null, uploaded_by: null, uploaded_by_name: null, reviewed_at: null, reviewed_by: null,
  reviewed_by_name: null, review_note: null, uploaded_via: 'bank', source: null, document_date: null,
  requirement_id: 'r1', name: 'Proof of income', document_type: 'payslip', max_age_days: 90,
  description: null, provided_by: 'borrower', mandatory: true, position: 1, stage_def_id: 's1',
  stage_label: 'Credit Documentation', stage_position: 1, stage_status: 'active', ...over,
})

let root: Root
let host: HTMLDivElement
async function render(docs: DealDocument[], readOnly = false) {
  get.mockResolvedValue(docs)
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  await act(async () => {
    root.render(<QueryClientProvider client={new QueryClient()}><DealChecklist pipelineId="p1" readOnly={readOnly} /></QueryClientProvider>)
  })
  // let the query resolve and React commit
  for (let i = 0; i < 3; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
}
afterEach(() => { act(() => root.unmount()); host.remove(); get.mockReset(); post.mockReset() })
const buttons = () => [...host.querySelectorAll('button')].map((b) => b.textContent?.trim())

describe('DealChecklist', () => {
  it('summarises progress and groups by stage', async () => {
    await render([doc({}), doc({ id: 'd2', name: 'Bank statements', status: 'verified' })])
    expect(host.textContent).toContain('1 of 2 required documents')
    expect(host.querySelector('section[aria-label="Credit Documentation"]')).not.toBeNull()
  })

  it('a required document can be uploaded or waived, not verified', async () => {
    await render([doc({})])
    expect(buttons()).toEqual(expect.arrayContaining(['Upload', 'Waive']))
    expect(buttons()).not.toContain('Verify')
  })

  it('a received document can be verified or rejected', async () => {
    await render([doc({ status: 'received', file_name: 'payslips.pdf' })])
    expect(buttons()).toEqual(expect.arrayContaining(['Verify', 'Reject', 'Replace file']))
  })

  it('verifies the file on screen, and shows the new one when it was replaced meanwhile', async () => {
    const at = '2026-12-26T09:30:00.123456+00:00'
    await render([doc({ status: 'received', file_name: 'old.pdf', uploaded_at: at })])
    get.mockResolvedValue([doc({ status: 'received', file_name: 'new.pdf', uploaded_at: '2026-12-26T10:00:00+00:00' })])
    post.mockRejectedValue(new Error('A new file arrived since you opened this. Look at it first.'))
    await act(async () => { [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Verify')!.click() })
    for (let i = 0; i < 3; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
    expect(post).toHaveBeenCalledWith('/pipelines/p1/documents/d1/verify', { note: undefined, seen_uploaded_at: at })
    expect(host.textContent).toContain('A new file arrived')
    expect(host.textContent).toContain('new.pdf')
  })

  it('says when a document has left the workflow, and lets it be waived', async () => {
    await render([doc({ still_asked: false }), doc({ id: 'd2', name: 'Old', still_asked: false, status: 'verified' })])
    expect(host.textContent?.match(/No longer in this workflow/g)).toHaveLength(1)
    expect(buttons()).toContain('Waive')
  })

  it('a document can be given to a colleague until it is done', async () => {
    await render([doc({}), doc({ id: 'd2', name: 'Done', status: 'verified' })])
    expect(buttons().filter((b) => b === 'Assign')).toHaveLength(1)
    act(() => root.unmount()); host.remove()
    await render([doc({})], true)
    expect(buttons()).not.toContain('Assign')
  })

  it('waiving needs a reason', async () => {
    await render([doc({})])
    const waive = [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Waive')!
    act(() => { waive.click() })
    const confirm = [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Waive document')!
    act(() => { confirm.click() })
    expect(post).not.toHaveBeenCalled()
    expect(host.textContent).toContain('Add a note')
  })

  it('shows why a document was rejected', async () => {
    await render([doc({ status: 'rejected', review_note: 'Only 2 payslips', file_name: 'p.pdf' })])
    expect(host.textContent).toContain('Only 2 payslips')
  })

  it('is read-only on a closed deal', async () => {
    await render([doc({ status: 'received', file_name: 'p.pdf' })], true)
    expect(buttons().filter((b) => ['Upload', 'Verify', 'Waive', 'Reject'].includes(b ?? ''))).toEqual([])
  })
})

describe('borrower uploads', () => {
  it('say who uploaded, from where, and the date the document covers', async () => {
    const { uploaderLabel } = await import('../uploader')
    expect(uploaderLabel(doc({ uploaded_by_name: 'Asha' }))).toBe('Asha')
    expect(uploaderLabel(doc({ uploaded_via: 'borrower', source: 'new' }))).toBe('borrower')
    expect(uploaderLabel(doc({ uploaded_via: 'borrower', source: 'vault', document_date: '2026-09-30' })))
      .toMatch(/^borrower, from their vault, dated 30 Sep(t)? 2026$/)
  })
})
