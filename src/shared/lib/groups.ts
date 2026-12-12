
// ─── Payloads ─────────────────────────────────────────────────

/** Expand ['*'] into the full key list for display. */
export function resolvePermissions(
  permissions: string[],
  allKeys: string[],
): string[] {
  return permissions.includes('*') ? allKeys : permissions
}
