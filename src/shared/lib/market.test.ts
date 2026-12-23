import { afterEach, describe, expect, it } from 'vitest'
import { formatAmount } from './format'
import { SESSION_CONTEXT_KEY, currency, market } from './market'

afterEach(() => sessionStorage.clear())

describe('market', () => {
  it('is Mauritius until the session says otherwise', () => {
    expect(currency()).toBe('MUR')
    sessionStorage.setItem(SESSION_CONTEXT_KEY, JSON.stringify({ market: { country: 'KE', currency: 'KES', locale: 'en-KE', id_document_label: 'National ID' } }))
    expect(market().id_document_label).toBe('National ID')
    expect(formatAmount(5000)).toBe('KES 5,000')
    expect(formatAmount(5000, 'INR')).toBe('INR 5,000')
  })
  it('a market without rules yet still shows dates and numbers', () => {
    sessionStorage.setItem(SESSION_CONTEXT_KEY, JSON.stringify({ market: { country: 'KE', currency: 'KES', locale: null, id_document_label: null } }))
    expect(formatAmount(5000)).toBe('KES 5,000')
  })
  it('survives a broken session', () => {
    sessionStorage.setItem(SESSION_CONTEXT_KEY, '{')
    expect(currency()).toBe('MUR')
  })
})
