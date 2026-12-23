/** What a caller gets for an empty answer and for each kind of refusal. */
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('./ficiumAuth', () => ({ getValidAccessToken: async () => 'token', signOut: vi.fn() }))

import { portalApi } from './portalApi'

const answer = (status: number, body?: unknown) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(
    body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body), { status })))
const refusal = () => portalApi.get('/x').then(() => 'no error', (e: Error) => e.message)

afterEach(() => vi.unstubAllGlobals())

describe('portalApi', () => {
  it('an empty answer is a success: deletes used to show an error after they worked', async () => {
    answer(204)
    await expect(portalApi.delete('/webhooks/w1')).resolves.toBeUndefined()
  })

  it('says what the server said', async () => {
    answer(409, { detail: 'A change to this endpoint is already waiting for approval.' })
    expect(await refusal()).toBe('A change to this endpoint is already waiting for approval.')
    answer(422, { detail: [{ msg: 'Field required', loc: ['body', 'label'] }, { msg: 'Input should be a valid URL' }] })
    expect(await refusal()).toBe('Field required. Input should be a valid URL')
    answer(403, { detail: { code: 'module_not_licensed', message: 'Module is not licensed for this institution.' } })
    expect(await refusal()).toBe('Module is not licensed for this institution.')
  })

  it('gives the request id to quote when the fault is ours', async () => {
    answer(500, { detail: 'Something went wrong on our side. Quote the request id to Ficium support.', request_id: 'ab12' })
    expect(await refusal()).toContain('support. (ab12)')
    answer(502, '<html>Bad gateway</html>')
    expect(await refusal()).toBe('Portal API error 502')
  })
})
