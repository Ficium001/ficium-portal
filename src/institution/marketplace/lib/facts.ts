/** What a bank knows about a client who asks for credit, and who says so (contract 1.17.0, phase 1). */
import { currency, locale } from '@/shared/lib/market'
import type { MarketplaceRequest } from '@/institution/types/institution'

interface Fact { item: string; answer: string; who: string }

const TOLD = 'Told by the client'
const WORKED_OUT = 'Worked out by Ficium'
const WORK: Record<string, string> = {
  employed: 'Employed', self_employed: 'Self-employed', business_owner: 'Business owner', freelance: 'Freelance',
  retired: 'Retired', student: 'Student', unemployed: 'Not working',
}
const words = (s: string) => WORK[s] ?? s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
const money = (v: number, ccy = currency()) => `${ccy} ${Math.round(Number(v)).toLocaleString(locale())}`

/** Several people ask: each one's figures side by side, and all of them together. Null when one person asks. */
export function jointFigures(r: MarketplaceRequest): { heads: string[]; rows: { item: string; cells: string[] }[]; read: string } | null {
  const m = r.metadata ?? {}
  if (!m.co_applicants?.length) return null
  const people = [m, ...m.co_applicants.map((c) => c.profile)]
  const all = m.joint
  const pct = (v?: number | null) => (v == null ? '—' : `${Math.round(Number(v))}% of pay`)
  const repays = (v?: number | null) => (v == null ? '—' : Number(v) === 0 ? 'Nothing' : `${money(v)} a month`)
  const rows: { item: string; cells: string[] }[] = []
  const add = (item: string, each: (p: (typeof people)[number]) => string, together = '') => {
    const cells = people.map(each)
    if (cells.some((x) => x !== '—') || (together && together !== '—')) rows.push({ item, cells: all ? [...cells, together] : cells })
  }
  add('Identity', (p) => (p.kyc_verified == null ? '—' : p.kyc_verified ? 'Confirmed' : 'Not confirmed yet'))
  add('Age', (p) => (p.age == null ? '—' : String(p.age)))
  add('Work', (p) => (p.employment_status ? words(p.employment_status) : '—'))
  add('Pay before deductions', (p) => (p.gross_monthly_income == null ? '—' : `${money(p.gross_monthly_income)} a month`), all?.gross_monthly_income == null ? '—' : `${money(all.gross_monthly_income)} a month`)
  add('Who says so', (p) => (p.income_basis === 'checked' ? 'Checked by Ficium' : p.income_basis === 'payslip_provided' ? 'Payslip provided, not checked' : p.gross_monthly_income == null ? '—' : TOLD))
  add('Repays now', (p) => repays(p.existing_monthly_repayment), repays(all?.existing_monthly_repayment))
  add("Ficium's tier", (p) => p.risk_tier ?? '—')
  if (all) for (const [item, k] of [['Repayments today', 'dsr_current_pct'], ['With this loan', 'dsr_post_pct']] as const) {
    if (all[k] != null) rows.push({ item, cells: [pct(m[k]), ...m.co_applicants.map(() => ''), pct(all[k])] })
  }
  return {
    heads: ['First person', ...m.co_applicants.map((c, i) => (c.role === 'guarantor' ? 'Guarantor' : `Person ${i + 2}`)), ...(all ? ['Together'] : [])],
    rows,
    read: r.joint_facts?.gross_monthly_income != null ? 'Your rules read the figures together.' : "Your rules read the first person's figures.",
  }
}

export function clientFacts(r: MarketplaceRequest): Fact[] {
  const m = r.metadata ?? {}
  const out: Fact[] = []
  const add = (item: string, answer: string | null, who: string) => { if (answer) out.push({ item, answer, who }) }

  add('Identity', m.kyc_verified == null ? null : m.kyc_verified ? 'Confirmed' : 'Not confirmed yet', 'Checked by Ficium')
  const years = m.years_employed != null ? `${m.years_employed} ${Number(m.years_employed) === 1 ? 'year' : 'years'}` : null
  add('Work', m.employment_status ? [words(m.employment_status), m.employment_type?.toLowerCase(), years].filter(Boolean).join(', ') : null, TOLD)
  const checked = m.income_basis === 'checked'
  add('Pay before deductions', m.gross_monthly_income == null ? null
    : m.income_amount != null ? `${money(m.income_amount, m.income_currency)} a month, about ${money(m.gross_monthly_income)}`
      : `${money(m.gross_monthly_income)} a month`, checked ? 'Checked by Ficium' : TOLD)
  if (m.gross_monthly_income != null && !checked) {
    const has = m.income_basis === 'payslip_provided'
    add('Payslip', has ? 'Provided' : 'Not provided', has ? 'Not checked by Ficium' : '')
  }
  add('Repays now', m.existing_monthly_repayment == null ? null
    : Number(m.existing_monthly_repayment) === 0 ? 'Nothing' : `${money(m.existing_monthly_repayment)} a month`, TOLD)
  add('Repayments today', m.dsr_current_pct != null ? `${m.dsr_current_pct}% of pay` : null, WORKED_OUT)
  // Without a rate the figure left interest out (requests sent before contract 1.15.0): it would look too good.
  add('With this loan', m.dsr_post_pct != null && m.dsr_example_rate != null ? `About ${Math.round(m.dsr_post_pct)}% of pay` : null,
    `${WORKED_OUT}, at ${+(Number(m.dsr_example_rate) * 100).toFixed(2)}%`)
  const asked = r.currency ?? currency()
  if (m.income_currency && m.dsr_post_pct != null) {
    if (m.income_currency !== asked) add('Exchange rate risk', `Paid in ${m.income_currency}, asks for ${asked}. Repayments move with the rate.`, WORKED_OUT)
    else if (asked !== currency()) add('Exchange rate risk', `None on repayments: paid in ${asked} too`, WORKED_OUT)
  }
  return out
}
