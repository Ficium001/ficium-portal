/**
 * The portal's menu, built from the modules: the daily work, then
 * Setup (how the bank is configured). The shell, the page finder, the Setup overview and the
 * dashboard all read these, so a page is described once, in its module's manifest.
 */
import { FEATURE_MODULES } from './features'
import { INBOX_QUEUES, SETUP_SECTIONS } from './select'
import { STAGES } from './stages'
import type { NavContribution, SetupGroup } from './types'
import type { Countable } from './useCounts'

export type NavPage = Omit<NavContribution, 'order'>
export interface NavGroup { label: string; items: NavPage[] }

const DASHBOARD: NavPage = {
  path: '/dashboard', label: 'Dashboard', iconKey: 'LayoutDashboard', moduleKeys: ['inst:dashboard'],
  about: 'What needs you today, and how your bank is doing.', words: 'home overview',
}

const QUEUES: NavPage[] = INBOX_QUEUES.map((q) => ({
  path: `/inbox?section=${q.key}`, label: q.label, about: q.about, iconKey: q.iconKey, words: q.words,
  moduleKeys: [q.moduleKey], useBadge: q.useCount,
}))

export const MAIN_NAV: readonly NavGroup[] = STAGES.map(({ id, label }) => ({
  label,
  items: id === 'home' ? [DASHBOARD] : id === 'authorisation' ? QUEUES
    : FEATURE_MODULES.filter((m) => m.stage === id).flatMap((m) => m.nav ?? []).sort((a, b) => a.order - b.order),
})).filter((g) => g.items.length > 0)

const SETUP_GROUPS: { id: SetupGroup; label: string }[] = [
  { id: 'people',       label: 'People and access' },
  { id: 'developers',   label: 'Developers' },
  { id: 'offers',       label: 'What you offer' },
  { id: 'rules',        label: 'Rules and approvals' },
  { id: 'bank',         label: 'Your bank' },
  { id: 'records',      label: 'Records' },
]

const SETUP_PAGES = SETUP_SECTIONS.flatMap((s) => [
  { group: s.group, path: `/setup?section=${s.key}`, label: s.label, about: s.about, iconKey: s.iconKey, words: s.words, moduleKeys: [s.moduleKey] },
  ...(s.pages ?? []).map((p) => ({
    group: p.group, path: `/setup?section=${s.key}&tab=${p.tab}`, label: p.label, about: p.about, iconKey: p.iconKey, words: p.words, only: p.only, moduleKeys: [s.moduleKey],
  })),
])

export const SETUP_NAV: readonly NavGroup[] = SETUP_GROUPS
  .map(({ id, label }) => ({ label, items: SETUP_PAGES.filter((p) => p.group === id).map(({ group: _, ...p }) => p) }))
  .filter((g) => g.items.length > 0)

export const SETUP_HOME: NavPage = {
  path: '/setup', label: 'Setup', iconKey: 'Settings', moduleKeys: [...new Set(SETUP_PAGES.flatMap((p) => p.moduleKeys))],
  about: 'Products, rules, people and your own systems.', words: 'settings configuration',
}

/** Menu items that carry a count, keyed by path. */
export const NAV_BADGES: readonly Countable[] = MAIN_NAV.flatMap((g) => g.items)
  .filter((i): i is NavPage & { useBadge: (enabled: boolean) => number } => !!i.useBadge)
  .map((i) => ({ key: i.path, moduleKeys: i.moduleKeys, useCount: i.useBadge }))

/** Only the pages this person may open, and that are of use to a bank that runs this way. */
export const visibleNav = (nav: readonly NavGroup[], allowed: Record<string, boolean>, runs?: string): NavGroup[] =>
  nav.map((g) => ({ ...g, items: g.items.filter((i) => i.moduleKeys.some((k) => allowed[k]) && (!i.only || i.only === runs)) })).filter((g) => g.items.length > 0)

/** Which entry an address belongs to: the one that agrees with most of it. A record belongs to its list. */
export function locate(nav: readonly NavGroup[], pathname: string, search: string): { group: string; page: NavPage } | null {
  const here = new URLSearchParams(search)
  let best: { group: string; page: NavPage } | null = null
  let most = -1
  for (const g of nav) for (const page of g.items) {
    const [base = '', query = ''] = page.path.split('?')
    const wants = [...new URLSearchParams(query)]
    if (pathname !== base && !pathname.startsWith(`${base}/`)) continue
    if (!wants.every(([k, v]) => here.get(k) === v)) continue
    if (wants.length > most) { best = { group: g.label, page }; most = wants.length }
  }
  // /inbox on its own shows the first queue the person has.
  if (!best && pathname === '/inbox') {
    for (const g of nav) { const page = g.items.find((i) => i.path.startsWith('/inbox?')); if (page) return { group: g.label, page } }
  }
  return best
}

/** Pages matching every word typed: name first, then what the page is about. */
export function findPages(nav: readonly NavGroup[], q: string): { page: NavPage; group: string }[] {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const all = nav.flatMap((g) => g.items.map((page) => ({ page, group: g.label })))
  if (!words.length) return all
  const score = ({ page }: { page: NavPage }) => {
    const label = page.label.toLowerCase(), rest = `${page.about} ${page.words ?? ''}`.toLowerCase()
    if (!words.every((w) => label.includes(w) || rest.includes(w))) return -1
    return words.filter((w) => label.includes(w)).length * 2 + (label.startsWith(words[0]!) ? 1 : 0)
  }
  return all.map((h) => ({ h, s: score(h) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s).map((x) => x.h)
}
