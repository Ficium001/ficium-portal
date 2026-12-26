import { portalApi } from '@/shared/lib/portalApi'
import type { DealDocument } from '../types'

const base = (pid: string) => `/pipelines/${pid}/documents`

export const fetchDealDocuments = (pid: string) => portalApi.get<DealDocument[]>(base(pid))

export async function uploadDealDocument(pid: string, docId: string, file: File) {
  const { upload_url, storage_path } = await portalApi.post<{ upload_url: string; storage_path: string }>(
    `${base(pid)}/${docId}/upload-url`,
    { file_name: file.name, mime_type: file.type, file_size: file.size },
  )
  const put = await fetch(upload_url, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } })
  if (!put.ok) throw new Error('The upload failed. Check your connection and try again.')
  return portalApi.post<DealDocument>(`${base(pid)}/${docId}/receive`, {
    storage_path, file_name: file.name, mime_type: file.type, file_size: file.size,
  })
}

/** `seen`: when the file on screen arrived. The client may replace it until it is verified, so the answer must be about this one. */
export const reviewDealDocument = (
  pid: string, docId: string, action: 'verify' | 'reject' | 'waive', note?: string, seen?: string | null,
) => portalApi.post<DealDocument>(`${base(pid)}/${docId}/${action}`, { note, seen_uploaded_at: seen ?? undefined })

export const dealDocumentFileUrl = (pid: string, docId: string) =>
  portalApi.get<{ url: string; file_name: string }>(`${base(pid)}/${docId}/file`)
