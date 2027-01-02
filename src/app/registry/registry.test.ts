/**
 * Registry integrity: what makes "add a module by writing a manifest" safe.
 * If a manifest references a permission that doesn't exist, collides with
 * another module, or a catalogue module ends up with no surface, this fails.
 */
import { describe, it, expect } from 'vitest'
import { LEADS, MODULE_CATALOGUE } from '@/shared/lib/modules'
import { MODULES, ROUTES, USED_MODULE_KEYS } from '.'
import { MAIN_NAV, SETUP_HOME, SETUP_NAV, findPages, locate, visibleNav } from './nav'
import { DEAL_TABS, INBOX_QUEUES, PRODUCT_PANELS, SETUP_SECTIONS } from './select'
import { NAV_ICONS } from '@/shared/shell/icons'

const INSTITUTION_KEYS = new Set(
  MODULE_CATALOGUE.filter((m) => m.category === 'institution').map((m) => m.key),
)

const dupes = (xs: string[]) => xs.filter((x, i) => xs.indexOf(x) !== i)

describe('module registry', () => {
  it('module ids are unique', () => {
    expect(dupes(MODULES.map((m) => m.id))).toEqual([])
  })

  it('every permission key a module uses exists in the catalogue', () => {
    expect([...USED_MODULE_KEYS].filter((k) => !INSTITUTION_KEYS.has(k))).toEqual([LEADS])     // not a page to give
  })

  it('every institution permission has a surface (nothing orphaned)', () => {
    // inst:dashboard is the shell's Home; embedded keys gate part of another
    // module's screen (e.g. benefits inside Products), not a surface of their own.
    const embedded = new Set(MODULE_CATALOGUE.filter((m) => m.embeddedIn).map((m) => m.key))
    const orphans = [...INSTITUTION_KEYS].filter(
      (k) => k !== 'inst:dashboard' && !embedded.has(k) && !USED_MODULE_KEYS.has(k))
    expect(orphans).toEqual([])
  })

  it('route paths are unique', () => {
    expect(dupes(ROUTES.map((r) => r.path))).toEqual([])
  })

  it('contribution keys are unique within each extension point', () => {
    expect(dupes(INBOX_QUEUES.map((q) => q.key))).toEqual([])
    expect(dupes(SETUP_SECTIONS.map((s) => s.key))).toEqual([])
    expect(dupes(DEAL_TABS.map((t) => t.key))).toEqual([])
    expect(dupes(PRODUCT_PANELS.map((p) => p.key))).toEqual([])
  })

  it('autobid shows its rules on each product (Products page)', () => {
    expect(PRODUCT_PANELS.find((p) => p.key === 'autobid-rules')?.moduleKey).toBe('inst:autobid')
  })

  it('every Setup page brings the shared margins and a title', () => {
    // The shell gives a page neither: without PageFrame its text sits against the menu.
    const src = import.meta.glob<string>('/src/institution/**/*.tsx', { query: '?raw', import: 'default', eager: true })
    const pages = Object.entries(src).filter(([, t]) => t.includes('setupSections:')).map(([path, t]) => {
      const name = /element: <(\w+)/.exec(t.slice(t.indexOf('setupSections:')))![1]!
      const from = new RegExp(`const ${name}\\s*=[^']*'([^']+)'|import [^;\\n]*\\b${name}\\b[^'\\n]*'([^']+)'`).exec(t)!.slice(1).find(Boolean)!
      return `${from.replace(/^@/, '/src').replace(/^\.\//, path.replace(/[^/]+$/, ''))}.tsx`
    })
    expect(pages.length).toBe(SETUP_SECTIONS.length)
    expect(pages.filter((p) => !/<PageFrame/.test(src[p]!) || !/<SectionHeader/.test(src[p]!))).toEqual([])
  })

  it('every menu entry points at a registered route, has an icon that exists and says what it is for', () => {
    const paths = new Set(ROUTES.map((r) => r.path)).add('/dashboard')
    const pages = [...MAIN_NAV, ...SETUP_NAV].flatMap((g) => g.items).concat(SETUP_HOME)
    for (const p of pages) {
      expect(paths, p.path).toContain(p.path.split('?')[0])
      expect(Object.keys(NAV_ICONS), p.iconKey).toContain(p.iconKey)
      expect(p.about.length, p.label).toBeGreaterThan(20)
    }
    expect(dupes(pages.map((p) => p.path))).toEqual([])
    expect(dupes(pages.map((p) => p.label))).toEqual([])
  })

  it('catalogue hub paths match a real tab for the same key', () => {
    for (const m of MODULE_CATALOGUE.filter((x) => x.path.includes('?section=') && !x.embeddedIn)) {
      const [base, query] = m.path.split('?')
      const section = new URLSearchParams(query).get('section')
      const host = base === '/inbox' ? INBOX_QUEUES : base === '/setup' ? SETUP_SECTIONS : []
      expect(host.find((x) => x.key === section)?.moduleKey).toBe(m.key)
    }
  })

  it('the menu follows the order a deal moves in; Setup follows, people and developers first', () => {
    expect(MAIN_NAV.map((g) => `${g.label}: ${g.items.map((i) => i.label).join(', ')}`)).toEqual([
      ': Dashboard, My team',
      'Marketplace: Requests, Bids, Autobid, Messages',
      'Approvals: Offers to clients, Credit decisions, Team and setup, Autobid changes',
      'Deals: All deals, My tasks',
      'Insights: Analytics',
    ])
    expect(SETUP_NAV.map((g) => `${g.label}: ${g.items.map((i) => i.label).join(', ')}`)).toEqual([
      'People and access: People and departments, Sign-in security',
      'Developers: API overview, API calls, Events, API keys, Webhooks, Test requests',
      'What you offer: Products and pricing, Client tiers, Document templates',
      'Rules and approvals: Workflows, Credit approval, Four-eyes controls',
      'Your bank: Bank profile, Working hours, Compliance documents, Plan and usage',
      'Records: Audit log',
    ])
  })

  it('keeps the addresses portal-api puts in emails and offer setup', () => {
    const setup = SETUP_NAV.flatMap((g) => g.items.map((i) => i.path)), main = MAIN_NAV.flatMap((g) => g.items.map((i) => i.path))
    for (const p of ['/setup?section=team', '/setup?section=credit-approval', '/setup?section=documents', '/setup?section=institution&tab=webhooks', '/setup?section=institution&tab=api-keys', '/setup?section=institution&tab=api-calls']) expect(setup).toContain(p)
    for (const p of ['/inbox?section=credit', '/inbox?section=bids', '/inbox?section=internal', '/tasks']) expect(main).toContain(p)
  })
})

describe('the menu', () => {
  const at = (nav: typeof MAIN_NAV, path: string) => { const [p = '', q = ''] = path.split('?'); return locate(nav, p, q)?.page.label }
  it('knows which entry an address belongs to', () => {
    expect(at(MAIN_NAV, '/inbox?section=credit')).toBe('Credit decisions')
    expect(at(MAIN_NAV, '/inbox')).toBe('Offers to clients')
    expect(at(MAIN_NAV, '/bids/new/r1')).toBe('Bids')
    expect(at(MAIN_NAV, '/deals/d1?tab=documents')).toBe('All deals')
    expect(at(SETUP_NAV, '/setup?section=institution')).toBe('Bank profile')
    expect(at(SETUP_NAV, '/setup?section=institution&tab=webhooks')).toBe('Webhooks')
    expect(at(SETUP_NAV, '/setup?section=team&tab=people')).toBe('People and departments')
    expect(at(SETUP_NAV, '/setup')).toBeUndefined()
  })
  it('shows only what the person may open, and no empty groups', () => {
    const mine = visibleNav(MAIN_NAV, { 'inst:pipeline': true, 'inst:approvals': true })
    expect(mine.map((g) => [g.label, g.items.map((i) => i.label)])).toEqual([['Approvals', ['Credit decisions']], ['Deals', ['All deals', 'My tasks']]])
    expect(visibleNav(SETUP_NAV, {})).toEqual([])
  })
  it('finds a page by its name first, then by what it is about', () => {
    const first = (q: string) => findPages([...MAIN_NAV, ...SETUP_NAV], q)[0]?.page.label
    expect(first('webh')).toBe('Webhooks')
    expect(first('password')).toMatch(/People and departments|Sign-in security/)
    expect(first('core banking')).toBe('API keys')
    expect(findPages(MAIN_NAV, 'zzz')).toEqual([])
  })
})
