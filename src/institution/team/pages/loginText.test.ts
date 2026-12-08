import { describe, it, expect } from 'vitest'
import { loginText } from './InstitutionUsers'

describe('Members: sign-in line', () => {
  it.each([
    [{ available: false }, 'unavailable'],
    [{ available: true, password_set: false }, 'Invitation pending'],
    [{ available: true, password_set: true, authenticator_set: false }, 'authenticator not set up'],
    [{ available: true, password_set: true, authenticator_set: true }, 'Password and authenticator set'],
  ])('%j', (l, text) => expect(loginText(l)).toContain(text))
})
