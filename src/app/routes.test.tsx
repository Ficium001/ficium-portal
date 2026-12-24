/** No address and no crash may show React Router's own page for developers. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { router } from './routes'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLElement
let root: Root
beforeEach(() => {
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove(); vi.restoreAllMocks() })

it('says so at an address that does not exist', async () => {
  await act(async () => { await router.navigate('/no-such-page') })
  await act(async () => root.render(<RouterProvider router={router} />))
  expect(host.querySelector('h1')?.textContent).toBe('Page not found')
  expect(host.querySelector('button')?.textContent).toBe('Go to the dashboard')
})

it('offers to reload when a page fails', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const Broken = () => { throw new Error('broken') }
  const failing = createMemoryRouter([{ errorElement: router.routes[0]!.errorElement, children: [{ path: '/', element: <Broken /> }] }])
  await act(async () => root.render(<RouterProvider router={failing} />))
  expect(host.textContent).toContain('Something went wrong')
  expect(host.textContent).not.toContain('broken')
})
