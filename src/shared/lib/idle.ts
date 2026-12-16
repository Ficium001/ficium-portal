/**
 * Idle sign-out: the bank's own setting (Setup › Security, ADR 0009), from /session;
 * 5 minutes if it is not known or out of range. A warning one minute before.
 */
const DEFAULT_IDLE_MIN = 5

export function idleTimes(minutes: unknown): { warnMs: number; logoutMs: number } {
  const m = typeof minutes === 'number' && Number.isInteger(minutes) && minutes >= 5 && minutes <= 30
    ? minutes : DEFAULT_IDLE_MIN
  const logoutMs = m * 60 * 1000
  return { warnMs: logoutMs - 60 * 1000, logoutMs }
}
