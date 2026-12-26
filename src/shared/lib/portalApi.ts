// =============================================================
// Ficium Portal — Portal API client
// Thin fetch wrapper for ficium-portal-api (FastAPI backend).
// Attaches the Keycloak access token from sessionStorage and
// auto-refreshes the token if near expiry.
// =============================================================
import { noteBankData } from "./bankData"
import { config } from "./config"
import { getValidAccessToken, signOut } from "./ficiumAuth"

// No fallback to the service's own address (see ficiumAuth.ts): fails closed.
export const API_URL = config.apiUrl ?? "https://api-url-not-configured.invalid"

export class PortalApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = "PortalApiError"
    this.status = status
  }
}

interface ErrorBody {
  detail?: string | { msg?: string }[] | { message?: string }
  message?: string
  request_id?: string
}

/** What the API said, in words: its own sentence, the fields it could not read, or the
 *  request id to quote to Ficium when the fault is ours. */
async function errorFrom(res: Response): Promise<PortalApiError> {
  let body: ErrorBody | null = null
  try { body = (await res.json()) as ErrorBody } catch { /* not JSON: a proxy's page */ }
  const detail = body?.detail
  const said =
    typeof detail === "string" ? detail
    : Array.isArray(detail) ? detail.map((d) => d.msg).filter(Boolean).join(". ")
    : detail?.message ?? body?.message
  const text = said || `Portal API error ${res.status}`
  return new PortalApiError(res.status, body?.request_id ? `${text} (${body.request_id})` : text)
}

async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const token = await getValidAccessToken()
  if (!token) {
    // No valid token — force logout rather than 401 loop
    await signOut()
    throw new PortalApiError(401, "Session expired")
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...init.headers,
    },
  })

  if (res.status === 401) {
    // Token was rejected by the API itself (not just locally expired).
    // Force a clean logout rather than letting callers retry against
    // a dead token.
    await signOut()
    throw new PortalApiError(401, "Session expired")
  }

  noteBankData(res.headers)
  if (!res.ok) throw await errorFrom(res)
  if (res.status === 204) return undefined as T     // done, nothing to say (deletes)
  return res.json() as Promise<T>
}

export const portalApi = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "POST", body: JSON.stringify(body) }),
  put: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "PUT", body: JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "PATCH", body: JSON.stringify(body) }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),

  /** Multipart POST (file uploads) — browser sets the Content-Type boundary. */
  postForm: async <T>(path: string, form: FormData): Promise<T> => {
    const token = await getValidAccessToken()
    if (!token) { await signOut(); throw new PortalApiError(401, "Session expired") }
    const res = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` }, // no Content-Type: browser sets boundary
      body: form,
    })
    if (res.status === 401) { await signOut(); throw new PortalApiError(401, "Session expired") }
    noteBankData(res.headers)
    if (!res.ok) throw await errorFrom(res)
    return res.json() as Promise<T>
  },

  /** Binary GET — returns a Blob (generated document downloads). */
  getBlob: async (path: string): Promise<Blob> => {
    const token = await getValidAccessToken()
    if (!token) { await signOut(); throw new PortalApiError(401, "Session expired") }
    const res = await fetch(`${API_URL}${path}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (res.status === 401) { await signOut(); throw new PortalApiError(401, "Session expired") }
    noteBankData(res.headers)
    if (!res.ok) throw await errorFrom(res)
    return res.blob()
  },
}
