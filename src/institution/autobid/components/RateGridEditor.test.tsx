import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { RateGridEditor, emptyGrid, fromGrid, toGrid, type GridDraft } from './RateGridEditor'
import { pricingSummary, pricingWhy } from '../lib/labels'

const g = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
g.IS_REACT_ACT_ENVIRONMENT = true

const TIERS = ['A', 'B', 'C', 'D']

describe('toGrid / fromGrid', () => {
  it('round-trips a grid, empty cells meaning no bid', () => {
    const g = { amount_bands: [0, 500000], term_bands: [0, 60],
                rates: { A: [[9.5, null], [9.2, 9.6]], B: [[11.5, 11.9], [11.2, 11.6]] } }
    expect(toGrid(fromGrid(g), false)).toEqual(g)
  })

  it('refuses bands that do not start at 0 or do not rise', () => {
    const d = fromGrid({ amount_bands: [0, 500000], term_bands: [0], rates: { A: [[9], [8]] } })
    expect(toGrid({ ...d, amountBands: ['100', '500000'] }, false)).toMatch(/start at 0/)
    expect(toGrid({ ...d, amountBands: ['0', '0'] }, false)).toMatch(/go up/)
    expect(toGrid({ ...d, termBands: ['0', '600'] , cells: { A: [['9', '9'], ['8', '8']] } }, false)).toMatch(/480/)
  })

  it('checks rates, or margins with a reference rate', () => {
    const d = fromGrid({ amount_bands: [0], term_bands: [0], rates: { A: [[-1.5]] } })
    expect(toGrid(d, false)).toMatch(/above 0/)
    expect(toGrid(d, true)).toEqual({ amount_bands: [0], term_bands: [0], rates: { A: [[-1.5]] } })
    expect(toGrid({ ...d, cells: { A: [['60']] } }, true)).toMatch(/−50 to \+50/)
  })

  it('refuses a grid that never bids', () => {
    expect(toGrid(emptyGrid(TIERS), false)).toMatch(/never bid/)
  })
})

function Harness({ onState }: { onState: (d: GridDraft) => void }) {
  const [d, setD] = useState<GridDraft>(emptyGrid(['A', 'B']))
  return <RateGridEditor value={d} tiers={['A', 'B']} margin={false}
                         onChange={(x) => { setD(x); onState(x) }} />
}

let root: Root | null = null
let host: HTMLDivElement | null = null
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null })

function mount(onState: (d: GridDraft) => void) {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => root!.render(<Harness onState={onState} />))
  return host
}
const byLabel = (el: HTMLElement, label: string) => {
  const x = el.querySelector(`[aria-label="${label}"]`)
  if (!x) throw new Error(`no element labelled ${label}`)
  return x as HTMLElement
}
const click = (el: HTMLElement) => act(() => { el.click() })
function type(el: HTMLElement, value: string) {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  act(() => { set.call(el, value); el.dispatchEvent(new Event('input', { bubbles: true })) })
}

describe('RateGridEditor', () => {
  it('adds a band to every tier and drops a switched-off tier', () => {
    let last: GridDraft | null = null
    const el = mount((d) => { last = d })
    click(byLabel(el, 'Add amount band'))
    expect(last!.amountBands).toHaveLength(2)
    expect(last!.cells.A).toHaveLength(2)
    expect(last!.cells.B).toHaveLength(2)
    click(byLabel(el, 'Bid on tier B'))
    expect(last!.rowKeys).toEqual(['A'])
    type(byLabel(el, 'Tier A, 0 – 500,000 MUR, 0+ months'), '9.75')
    expect(toGrid(last!, false)).toEqual({ amount_bands: [0, 500000], term_bands: [0],
                                          rates: { A: [[9.75], [null]] } })
  })

  it('"Any tier" keeps one table for deposits', () => {
    let last: GridDraft | null = null
    const el = mount((d) => { last = d })
    const btn = [...el.querySelectorAll('button')].find((b) => b.textContent === 'Any tier')!
    click(btn)
    expect(last!.rowKeys).toEqual(['ANY'])
    expect(el.querySelector('table[aria-label="Rates for any tier"]')).toBeTruthy()
  })
})

describe('pricing labels', () => {
  it('summarises how a rule prices', () => {
    expect(pricingSummary({ rate_pct: 9.9, rate_type: 'fixed', amount: { mode: 'requested' },
                            term: { mode: 'requested' }, rate_valid_days: 14 })).toBe('9.9% fixed')
    expect(pricingSummary({ grid: { amount_bands: [0, 1], term_bands: [0], rates: { A: [[1], [1]], B: [[1], [1]] } },
                            reference: { code: 'PLR' }, rate_type: 'variable', amount: { mode: 'requested' },
                            term: { mode: 'requested' }, rate_valid_days: 14 }))
      .toBe('Rate grid 2×2×1 · PLR + margin · variable')
    expect(pricingSummary({ rate_pct: 9.9, rate_type: 'fixed', amount: { mode: 'qualified' },
                            term: { mode: 'requested' }, rate_valid_days: 14 })).toBe('9.9% fixed · up to what the client qualifies for')
  })

  it('explains a priced bid', () => {
    expect(pricingWhy({ source: 'grid', tier: 'B', amount_band: '0-500,000 MUR', term_band: '60+ months',
                        reference_code: 'PLR', reference_rate_pct: 6.5, margin_pct: 1.75, rate_pct: 8.25 }))
      .toBe('PLR 6.5% + 1.75 = 8.25% · tier B, 0-500,000 MUR, 60+ months')
    expect(pricingWhy(null)).toBeNull()
  })
})
