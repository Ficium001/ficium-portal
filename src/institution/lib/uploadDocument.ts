/**
 * Send one compliance document: check it here, get a one-time upload address, upload, then record
 * it so Ficium's reviewers see it. A document is recorded only if the upload really succeeded.
 */
import { portalApi } from '@/shared/lib/portalApi'

const TYPES = ['application/pdf', 'image/png', 'image/jpeg']
const MAX_MB = 10
export const DOC_ACCEPT = '.pdf,.jpg,.jpeg,.png'
export const DOC_RULES = `PDF, JPG or PNG, up to ${MAX_MB} MB`

function documentProblem(file: { type: string; size: number }): string | null {
  if (!TYPES.includes(file.type)) return 'Choose a PDF, JPG or PNG file.'
  if (file.size === 0) return 'This file is empty.'
  if (file.size > MAX_MB * 1024 * 1024) return `This file is over ${MAX_MB} MB. Choose a smaller one.`
  return null
}

export async function uploadDocument(docTypeId: string, file: File): Promise<void> {
  const problem = documentProblem(file)
  if (problem) throw new Error(problem)
  const { upload_url, storage_path } = await portalApi.post<{ upload_url: string; storage_path: string }>(
    '/documents/upload-url', { doc_type_id: docTypeId, file_name: file.name, mime_type: file.type })
  let sent: Response
  try {
    sent = await fetch(upload_url, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } })
  } catch {
    throw new Error('The file could not be sent. Check your connection and try again.')
  }
  if (!sent.ok) throw new Error('The file could not be stored. Try again.')
  await portalApi.post('/documents', { doc_type_id: docTypeId, storage_path, file_name: file.name, mime_type: file.type })
}
