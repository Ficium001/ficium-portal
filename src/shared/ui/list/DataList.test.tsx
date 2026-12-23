/** The shared list: search, filters, sorting, pages, and rows that open. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DataList, type Column } from './DataList'

type R = { id: string; name: string; n: number | null; kind: string }
const ITEMS: R[] = [{ id: 'a', name: 'Item 10', n: 5, kind: 'x' }, { id: 'b', name: 'Item 9', n: null, kind: 'y' }, { id: 'c', name: 'item 2', n: 1, kind: 'x' }]
const COLS: Column<R>[] = [{ key: 'name', label: 'Name', sort: (r) => r.name, cell: (r) => r.name }, { key: 'n', label: 'Count', num: true, sort: (r) => r.n, cell: (r) => r.n ?? '—' }]

let root: Root, host: HTMLDivElement
const show = (id: string, props: Partial<Parameters<typeof DataList<R>>[0]> = {}) => {
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
  act(() => root.render(<MemoryRouter><DataList<R> id={id} label="Things" items={ITEMS} rowKey={(r) => r.id} columns={COLS} search={(r) => r.name} empty={<p>Nothing yet</p>} {...props} /></MemoryRouter>))
}
const names = () => [...host.querySelectorAll('tbody th')].map((t) => t.textContent)
const button = (t: string) => [...host.querySelectorAll('button')].find((b) => b.textContent?.startsWith(t))!
const set = (el: HTMLInputElement | HTMLSelectElement, v: string) => act(() => {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, v)
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
})
afterEach(() => { act(() => root.unmount()); host.remove() })

describe('DataList', () => {
  it('searches, filters, and clears both', () => {
    show('t1', { filters: [{ key: 'kind', label: 'Kind', options: [{ value: 'x', label: 'X' }], test: (r, v) => r.kind === v }] })
    set(host.querySelector('input')!, 'item 9'); expect(names()).toEqual(['Item 9'])
    set(host.querySelector('select')!, 'x'); expect(host.textContent).toContain('Nothing matches')
    act(() => button('Clear').click()); expect(names()).toHaveLength(3)
  })
  it('sorts numbers as numbers, with blanks last either way', () => {
    show('t2')
    act(() => button('Name').click()); expect(names()).toEqual(['item 2', 'Item 9', 'Item 10'])
    act(() => button('Count').click()); expect(names()).toEqual(['item 2', 'Item 10', 'Item 9'])
    act(() => button('Count').click()); expect(names()).toEqual(['Item 10', 'item 2', 'Item 9'])
  })
  it('opens a row in place, or hands it to the page', () => {
    show('t3', { expand: (r) => <p>About {r.id}</p> })
    expect(host.textContent).not.toContain('About a')
    act(() => host.querySelector<HTMLButtonElement>('tbody button')!.click()); expect(host.textContent).toContain('About a')
    act(() => button('Expand all').click()); expect(host.textContent).toContain('About c')
    act(() => root.unmount()); host.remove()
    const onOpen = vi.fn()
    show('t4', { onOpen })
    act(() => host.querySelector<HTMLTableRowElement>('tbody tr')!.click()); expect(onOpen).toHaveBeenCalledWith(ITEMS[0])
  })
  it('shows a page at a time, and the empty state when there is nothing', () => {
    show('t5', { items: Array.from({ length: 30 }, (_, i) => ({ id: String(i), name: `Row ${i}`, n: i, kind: 'x' })) })
    expect(host.textContent).toContain('1 to 25 of 30')
    act(() => host.querySelector<HTMLButtonElement>('[aria-label="Next page"]')!.click()); expect(names()).toHaveLength(5)
    act(() => root.unmount()); host.remove()
    show('t6', { items: [] }); expect(host.textContent).toBe('Nothing yet')
  })
})
