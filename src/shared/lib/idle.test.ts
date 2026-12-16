import { describe, expect, it } from 'vitest'
import { idleTimes } from './idle'

describe('idleTimes', () => {
  it("uses the bank's setting, warning a minute before", () => {
    expect(idleTimes(15)).toEqual({ warnMs: 14 * 60_000, logoutMs: 15 * 60_000 })
  })
  it('falls back to 5 minutes when unknown or out of range', () => {
    for (const v of [undefined, null, '15', 2, 45, 7.5]) {
      expect(idleTimes(v)).toEqual({ warnMs: 4 * 60_000, logoutMs: 5 * 60_000 })
    }
  })
})
