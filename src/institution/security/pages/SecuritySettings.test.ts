import { describe, expect, it } from 'vitest'
import { draftProblems, type Policy } from './SecuritySettings'

const LIMITS = {
  password_min_length: { min: 12, max: 64 }, password_history: { min: 5, max: 24 },
  password_expiry_days: { min: 0, max: 365 }, lockout_after_failures: { min: 3, max: 10 },
  idle_timeout_minutes: { min: 5, max: 30 }, max_session_hours: { min: 1, max: 10 },
}
const FLOOR: Policy = {
  password_min_length: 12, require_upper: false, require_lower: false, require_digit: false,
  require_special: false, password_history: 5, password_expiry_days: 0, lockout_after_failures: 5,
  second_factor: 'otp', idle_timeout_minutes: 5, max_session_hours: 10,
}

describe('draftProblems', () => {
  it('accepts the floor and anything stricter', () => {
    expect(draftProblems(FLOOR, LIMITS)).toEqual([])
    expect(draftProblems({ ...FLOOR, password_min_length: 16, idle_timeout_minutes: 15 }, LIMITS)).toEqual([])
  })
  it('refuses weaker values, blanks and impossible combinations', () => {
    expect(draftProblems({ ...FLOOR, password_min_length: 8 }, LIMITS)[0]).toMatch(/Minimum password length/)
    expect(draftProblems({ ...FLOOR, idle_timeout_minutes: NaN }, LIMITS)).toHaveLength(1)
    expect(draftProblems({ ...FLOOR, idle_timeout_minutes: 30, max_session_hours: 0 }, LIMITS).length).toBeGreaterThan(0)
  })
})
