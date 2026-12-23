import { describe, expect, it } from 'vitest'
import { ratePct, startForm, toTerms } from './form'
import { timeLeft } from './bids'

const base = startForm({ amount: 1_000_000, term_months: 240 }, 30)
const ok = (r: ReturnType<typeof toTerms>) => { if (!('terms' in r)) throw new Error(r.missing); return r.terms }

describe('offer form', () => {
  it('sends the rate as an exact fraction', () => {
    expect(ok(toTerms({ ...base, rate: '8.125' }, {}, 'instalment_loan')).rate).toBe(0.08125)
    expect(ok(toTerms({ ...base, rate: '8.7' }, {}, 'instalment_loan')).rate).toBe(0.087)
  })
  it('prices from a reference rate, and waits for the margin', () => {
    const f = { ...base, mode: 'reference' as const, reference: 'PLR', margin: '1.5' }
    expect(ratePct(f, { PLR: 7.25 })).toBe(8.75)
    expect(ok(toTerms(f, { PLR: 7.25 }, 'instalment_loan')).fee_structure?.reference).toEqual({ code: 'PLR', margin_pct: 1.5 })
    expect(toTerms({ ...f, margin: '' }, { PLR: 7.25 }, 'instalment_loan')).toHaveProperty('missing')
  })
  it('takes a percentage fee once, and refuses a half-typed fee', () => {
    const fee = { id: 0, label: 'Processing fee', type: 'percent' as const, value: '1', when: 'monthly' as const }
    expect(ok(toTerms({ ...base, rate: '9', fees: [fee] }, {}, 'instalment_loan')).fee_structure?.fees).toEqual([{ label: 'Processing fee', type: 'percent', value: 1, when: 'upfront' }])
    expect(toTerms({ ...base, rate: '9', fees: [{ ...fee, value: '' }] }, {}, 'instalment_loan')).toHaveProperty('missing')
  })
  it('accepts thousands separators and refuses nonsense', () => {
    expect(ok(toTerms({ ...base, rate: '9', amount: '1,250,000' }, {}, 'instalment_loan')).amount_offered).toBe(1_250_000)
    expect(toTerms({ ...base, rate: 'abc' }, {}, 'instalment_loan')).toHaveProperty('missing')
    expect(toTerms({ ...base, rate: '900' }, {}, 'instalment_loan')).toHaveProperty('missing')
  })
  it('says why only when the amount is lower than the client asked', () => {
    const f = { ...base, rate: '9', counterReason: ' Your income ' }
    expect(ok(toTerms({ ...f, amount: '700000' }, {}, 'instalment_loan', 1_000_000)).counter_reason).toBe('Your income')
    expect(ok(toTerms(f, {}, 'instalment_loan', 1_000_000)).counter_reason).toBeUndefined()
  })
  it('has no late charges on a deposit', () => {
    expect(ok(toTerms({ ...base, rate: '4', late: 'x' }, {}, 'pays_customer')).fee_structure?.late_charges).toBeUndefined()
  })
})

describe('time left', () => {
  const now = Date.parse('2026-12-22T10:00:00Z')
  it('is urgent inside a day', () => {
    expect(timeLeft('2026-12-22T10:30:00Z', now)).toEqual({ text: '30 min left', urgent: true })
    expect(timeLeft('2026-12-22T15:00:00Z', now)).toEqual({ text: '5 h left', urgent: true })
    expect(timeLeft('2026-12-26T10:00:00Z', now)).toEqual({ text: '4 days left', urgent: false })
    expect(timeLeft('2026-12-21T10:00:00Z', now).text).toBe('Closed')
  })
})
