/** Fees as a person types them, and as an offer or an autobid rule carries them. */
export interface Fee { label: string; type: 'fixed' | 'percent'; value: number; when: 'upfront' | 'monthly' }
export interface FeeRow { id: number; label: string; type: Fee['type']; value: string; when: Fee['when'] }

export const toRows = (fees: Fee[] | undefined): FeeRow[] =>
  (fees ?? []).map((f, id) => ({ id, label: f.label, type: f.type, value: String(f.value), when: f.when }))

/** The fees, or null while one has no name or no value. */
export function toFees(rows: FeeRow[]): Fee[] | null {
  const fees = rows.map((r): Fee => ({
    label: r.label.trim(), type: r.type, value: Number(r.value.replace(/[\s,]/g, '')),
    when: r.type === 'percent' ? 'upfront' : r.when,
  }))
  return fees.every((f) => f.label && Number.isFinite(f.value) && f.value > 0) ? fees : null
}
