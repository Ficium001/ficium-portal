/**
 * The frame around every page: the menu, the path at the top, page search and the account.
 *
 * The menu comes from the modules (app/registry/nav.ts) and shows only what this person's group and
 * the bank's plan include. Setup has a menu of its own that takes the place of the main one, so
 * neither gets long. On a phone the menu is a drawer.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Bell, ChevronDown, ChevronRight, LogOut, Menu, PanelLeft, Search, WifiOff, X } from 'lucide-react'
import { getTokenPayload, signOut as ficiumSignOut } from '@/shared/lib/ficiumAuth'
import { useMyGroup } from '@/shared/hooks/useMyGroup'
import { useModulesAccess } from '@/shared/hooks/useModuleAccess'
import { useMyInstitution } from '@/institution/hooks/useInstitution'
import { usePortalUnreadCount } from '@/institution/notifications/hooks/usePortalNotifications'
import { MAIN_NAV, NAV_BADGES, SETUP_HOME, SETUP_NAV, locate, visibleNav, type NavGroup, type NavPage } from '@/app/registry/nav'
import { useCounts } from '@/app/registry/useCounts'
import { useConnStatus, useSessionGuard } from '@/shared/shell/session'
import { NavIcon } from '@/shared/shell/icons'
import { PageFinder } from '@/shared/shell/PageFinder'
import FiciumLogo from '@/shared/ui/FiciumLogo'
import NotLiveBanner from './NotLiveBanner'

const ALL_KEYS = [...new Set([...MAIN_NAV, ...SETUP_NAV].flatMap((g) => g.items.flatMap((i) => i.moduleKeys)))]
const read = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const write = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private window: not remembered */ } }
const iconBtn = 'w-9 h-9 grid place-items-center rounded-lg text-muted hover:text-ink hover:bg-ink/5 focus-visible:outline-2 focus-visible:outline-ficium'

function IdleWarning({ onStay, onSignOut }: { onStay: () => void; onSignOut: () => void }) {
  return (
    <div className="fixed inset-0 bg-ink/40 grid place-items-center z-100 p-4" role="alertdialog" aria-labelledby="idle-title">
      <div className="bg-white rounded-2xl p-6 max-w-sm w-full">
        <h2 id="idle-title" className="font-display font-bold text-[20px] text-ink mb-2">Are you still there?</h2>
        <p className="text-[14px] text-muted mb-5">You’ll be signed out in a minute because nothing has happened for a while.</p>
        <div className="flex gap-2">
          <button onClick={onStay} autoFocus className="flex-1 bg-ficium hover:bg-ficium-deep text-white font-semibold py-2.5 rounded-lg text-[14px]">Stay signed in</button>
          <button onClick={onSignOut} className="flex-1 border border-line text-ink font-semibold py-2.5 rounded-lg hover:bg-rail text-[14px]">Sign out</button>
        </div>
      </div>
    </div>
  )
}

/** Groups fold and stay folded; the group holding the current page is always open. */
function MenuGroups({ groups, current, badges, slim = false }: {
  groups: readonly NavGroup[]; current?: string; badges: Record<string, number>; slim?: boolean
}) {
  const [shut, setShut] = useState<ReadonlySet<string>>(() => new Set((read('ficium_menu_shut') ?? '').split('|').filter(Boolean)))
  const toggle = (g: string) => setShut((s) => {
    const n = new Set(s); if (!n.delete(g)) n.add(g)
    write('ficium_menu_shut', [...n].join('|')); return n
  })
  return groups.map((g) => {
    const id = `menu-${g.label.toLowerCase().replace(/\W+/g, '-') || 'start'}`
    const open = slim || !g.label || !shut.has(g.label) || g.items.some((i) => i.path === current)
    return (
      <div key={g.label} className={g.label ? (slim ? 'mt-2 pt-2 border-t border-line' : 'mt-4') : ''}>
        {g.label && !slim && (
          <button type="button" aria-expanded={open} aria-controls={id} onClick={() => toggle(g.label)}
            className="w-full flex items-center justify-between px-2.5 py-1 rounded-md text-[12.5px] font-semibold text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-ficium">
            {g.label}<ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? '' : '-rotate-90'}`} aria-hidden />
          </button>
        )}
        <ul id={id} hidden={!open} className="mt-0.5 space-y-px">
          {g.items.map((i) => {
            const on = i.path === current, n = badges[i.path] ?? 0
            return (
              <li key={i.path}>
                <Link to={i.path} aria-current={on ? 'page' : undefined} title={slim ? i.label : undefined}
                  className={`relative flex items-center gap-3 rounded-lg text-[14px] focus-visible:outline-2 focus-visible:outline-ficium ${slim ? 'justify-center h-10' : 'px-2.5 py-[7px]'} ${
                    on ? 'bg-ficium/9 text-ficium font-semibold' : 'text-ink hover:bg-ink/5'}`}>
                  <NavIcon name={i.iconKey} className={`w-[17px] h-[17px] shrink-0 ${on ? '' : 'text-muted'}`} />
                  <span className={slim ? 'sr-only' : 'flex-1 truncate'}>{i.label}</span>
                  {n > 0 && (slim
                    ? <span className="absolute top-1.5 right-2.5 w-2 h-2 rounded-full bg-ficium" aria-label={`${n} waiting`} />
                    : <span className="min-w-5 text-center text-[13px] font-semibold tabular-nums text-ficium bg-ficium/10 rounded-md px-1.5">{n}</span>)}
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
    )
  })
}

function Account({ name, email, group, onSignOut }: { name: string; email: string; group: string; onSignOut: () => void }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', away)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', away) }
  }, [open])
  return (
    <div ref={box} className="relative">
      <button type="button" aria-expanded={open} aria-label="Your account" onClick={() => setOpen(!open)}
        className="w-8 h-8 ml-1 rounded-full bg-ink text-white text-[13px] font-semibold grid place-items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ficium">
        {(name || 'U').charAt(0).toUpperCase()}
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-60 w-64 bg-white border border-line rounded-xl shadow-lift p-1.5">
          <div className="px-3 py-2.5">
            <p className="text-[14px] font-semibold text-ink truncate">{name}</p>
            {email && <p className="text-[13px] text-muted truncate">{email}</p>}
            <p className="text-[13px] text-muted mt-1 truncate">{group}</p>
          </div>
          <button type="button" onClick={onSignOut} className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[14px] text-ink hover:bg-rail border-t border-line">
            <LogOut className="w-4 h-4 text-muted" aria-hidden /> Sign out
          </button>
        </div>
      )}
    </div>
  )
}

/** Where you are: group, page and, inside a record, a way back to its list. */
function Path({ here, inSetup, pathname }: { here: { group: string; page: NavPage } | null; inSetup: boolean; pathname: string }) {
  const sep = <ChevronRight className="w-3.5 h-3.5 text-muted/60 shrink-0" aria-hidden />
  const label = here?.page.label ?? (pathname === '/notifications' ? 'Notifications' : inSetup ? 'Setup' : '')
  const base = here?.page.path.split('?')[0]
  const inRecord = !!base && pathname !== base
  const quiet = 'hidden sm:inline text-muted truncate'
  return (
    <nav aria-label="Where you are" className="min-w-0 flex items-center gap-1.5 text-[14px]">
      {inSetup && here && <><Link to="/setup" className={`${quiet} hover:text-ink`}>Setup</Link><span className="hidden sm:inline">{sep}</span></>}
      {here?.group && !inSetup && <><span className={quiet}>{here.group}</span><span className="hidden sm:inline">{sep}</span></>}
      {inRecord && here
        ? <><Link to={here.page.path} className="text-muted hover:text-ink truncate">{here.page.label}</Link>{sep}<span className="font-semibold text-ink">Details</span></>
        : <span className="font-semibold text-ink truncate">{label}</span>}
    </nav>
  )
}

export default function PortalShell() {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const qc = useQueryClient()
  const { data: myGroup, isLoading: groupLoading, isError: groupError, refetch } = useMyGroup()
  const isBank = myGroup?.user_type === 'institution'
  const access = useModulesAccess(ALL_KEYS)
  const { data: bank } = useMyInstitution({ enabled: isBank })
  const { data: unread = 0 } = usePortalUnreadCount()
  const badges = useCounts(NAV_BADGES)
  const conn = useConnStatus()

  const [drawer, setDrawer] = useState(false)
  const [slimChoice, setSlim] = useState(() => read('ficium_menu') === 'slim')
  const [finding, setFinding] = useState(false)
  const main = useRef<HTMLElement>(null)
  const slim = slimChoice && !drawer

  const token = getTokenPayload()
  const email = typeof token?.email === 'string' ? token.email : ''
  const name = (typeof token?.display_name === 'string' && token.display_name) || email.split('@')[0] || 'User'

  const signOut = useCallback(async () => {
    await ficiumSignOut()
    qc.clear()
    navigate('/login?signedout=1')
  }, [navigate, qc])
  const { idleWarning, reset } = useSessionGuard(signOut)

  const mainNav = isBank ? visibleNav(MAIN_NAV, access.allowed) : []
  const setupNav = isBank ? visibleNav(SETUP_NAV, access.allowed) : []
  const inSetup = pathname === '/setup'
  const here = locate(inSetup ? setupNav : mainNav, pathname, search)
  const loading = groupLoading || access.isLoading

  // A new page starts at the top. The query matters too: Setup and Approvals keep their page there.
  const page = `${pathname}${here?.page.path ?? ''}`
  useEffect(() => { setDrawer(false); main.current?.scrollTo?.(0, 0) }, [page])
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setFinding(true) }
      if (e.key === 'Escape') setDrawer(false)
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])

  return (
    <div className="flex h-dvh bg-white text-ink font-body overflow-hidden">
      <a href="#main-content" onClick={(e) => { e.preventDefault(); main.current?.focus() }}
        className="sr-only focus:not-sr-only focus:fixed focus:z-100 focus:top-2 focus:left-2 focus:bg-white focus:px-3 focus:py-2 focus:rounded-lg focus:outline-2 focus:outline-ficium">Skip to the page</a>
      {idleWarning && <IdleWarning onStay={reset} onSignOut={signOut} />}

      {drawer && <button type="button" tabIndex={-1} aria-label="Close menu" onClick={() => setDrawer(false)} className="fixed inset-0 z-70 bg-ink/40 lg:hidden" />}
      <aside className={[
        'fixed lg:static inset-y-0 left-0 z-80 lg:z-auto flex flex-col bg-rail border-r border-line shrink-0 transition-transform lg:transition-none lg:visible',
        slim ? 'w-[288px] lg:w-[64px]' : 'w-[288px] lg:w-[252px]',
        drawer ? 'translate-x-0' : '-translate-x-full lg:translate-x-0 invisible',
      ].join(' ')}>
        <div className={`flex items-center gap-2.5 h-14 shrink-0 ${slim ? 'px-4 lg:justify-center lg:px-0' : 'px-4'}`}>
          <Link to="/dashboard" aria-label="Ficium, dashboard" className="flex items-center gap-2.5 min-w-0 rounded-md focus-visible:outline-2 focus-visible:outline-ficium">
            <FiciumLogo heightPx={22} className={slim ? '' : '-ml-2.5 -mr-1.5'} />
            {!slim && <span className="min-w-0">
              <span className="block text-[14.5px] font-semibold text-ink leading-tight truncate">{bank?.name ?? 'Ficium'}</span>
            </span>}
          </Link>
          <button type="button" aria-label="Close menu" onClick={() => setDrawer(false)} className={`${iconBtn} ml-auto lg:hidden`}><X className="w-5 h-5" aria-hidden /></button>
        </div>

        <nav aria-label={inSetup ? 'Setup menu' : 'Main menu'} className={`flex-1 overflow-y-auto pb-4 pt-1 ${slim ? 'px-2.5' : 'px-2.5'}`}>
          {loading ? (
            <div className="space-y-2 px-2.5 pt-2" role="status" aria-label="Loading your menu">
              {[70, 55, 62, 48, 66].map((w) => <div key={w} className="h-5 rounded bg-ink/6 animate-pulse" style={{ width: `${w}%` }} />)}
            </div>
          ) : isBank && mainNav.length + setupNav.length === 0 || groupError ? (
            !slim && <div className="px-2.5 pt-2 text-[13.5px]">
              <p className="font-semibold text-ink">{groupError ? 'Your menu could not be loaded' : 'You have no access yet'}</p>
              <p className="text-muted mt-1">{groupError ? 'Check your connection and try again.' : 'Ask your bank’s administrator to add you to a group.'}</p>
              {groupError && <button type="button" onClick={() => refetch()} className="mt-3 font-semibold text-ficium hover:underline">Try again</button>}
            </div>
          ) : inSetup ? (
            <>
              <Link to="/dashboard" title={slim ? 'Back to the main menu' : undefined}
                className={`flex items-center gap-3 rounded-lg text-[14px] text-muted hover:text-ink hover:bg-ink/5 focus-visible:outline-2 focus-visible:outline-ficium ${slim ? 'justify-center h-10' : 'px-2.5 py-[7px]'}`}>
                <ArrowLeft className="w-[17px] h-[17px] shrink-0" aria-hidden /><span className={slim ? 'sr-only' : ''}>Back to the main menu</span>
              </Link>
              <MenuGroups groups={[{ label: '', items: [SETUP_HOME] }, ...setupNav]} current={here?.page.path ?? '/setup'} badges={{}} slim={slim} />
            </>
          ) : <MenuGroups groups={mainNav} current={here?.page.path} badges={badges} slim={slim} />}
        </nav>

        {!inSetup && setupNav.length > 0 && (
          <div className="border-t border-line p-2.5">
            <Link to="/setup" title={slim ? 'Setup' : undefined}
              className={`flex items-center gap-3 rounded-lg text-[14px] text-ink hover:bg-ink/5 focus-visible:outline-2 focus-visible:outline-ficium ${slim ? 'justify-center h-10' : 'px-2.5 py-[7px]'}`}>
              <NavIcon name="Settings" className="w-[17px] h-[17px] text-muted shrink-0" /><span className={slim ? 'sr-only' : 'flex-1'}>Setup</span>
              {!slim && <ChevronRight className="w-4 h-4 text-muted" aria-hidden />}
            </Link>
          </div>
        )}
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 shrink-0 flex items-center gap-1.5 px-3 sm:px-4 border-b border-line bg-white">
          <button type="button" aria-label="Open menu" aria-expanded={drawer} onClick={() => setDrawer(true)} className={`${iconBtn} lg:hidden`}><Menu className="w-5 h-5" aria-hidden /></button>
          <button type="button" aria-label={slimChoice ? 'Widen the menu' : 'Narrow the menu'} aria-pressed={slimChoice}
            onClick={() => { write('ficium_menu', slimChoice ? 'wide' : 'slim'); setSlim(!slimChoice) }} className={`${iconBtn} hidden lg:grid`}><PanelLeft className="w-[18px] h-[18px]" aria-hidden /></button>
          <div className="flex-1 min-w-0 pl-1"><Path here={here} inSetup={inSetup} pathname={pathname} /></div>
          {isBank && (
            <button type="button" onClick={() => setFinding(true)} aria-label="Find a page"
              className="flex items-center gap-2 h-9 rounded-lg text-[13.5px] text-muted hover:text-ink hover:bg-ink/5 md:hover:bg-white px-2.5 md:border md:border-line md:w-56 md:hover:border-ink/25 focus-visible:outline-2 focus-visible:outline-ficium">
              <Search className="w-4 h-4 shrink-0" aria-hidden /><span className="hidden md:inline flex-1 text-left">Find a page</span><kbd className="hidden md:inline font-body text-[13px]">Ctrl K</kbd>
            </button>
          )}
          <Link to="/notifications" aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'} className={`${iconBtn} relative`}>
            <Bell className="w-[18px] h-[18px]" aria-hidden />
            {unread > 0 && <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-ficium ring-2 ring-white" aria-hidden />}
          </Link>
          <Account name={name} email={email} group={myGroup?.label ?? 'Member'} onSignOut={signOut} />
        </header>
        {conn !== 'connected' && (
          <p role="status" className="flex items-center gap-2 px-4 py-2 text-[13px] text-amber-900 bg-amber-50 border-b border-amber-200">
            <WifiOff className="w-4 h-4 shrink-0" aria-hidden />
            {conn === 'offline' ? 'Ficium can’t be reached. What you see may be out of date.' : 'Reconnecting to Ficium…'}
          </p>
        )}
        {isBank && <NotLiveBanner />}
        <main id="main-content" ref={main} tabIndex={-1} className="flex-1 overflow-auto outline-hidden"><Outlet /></main>
      </div>

      {finding && <PageFinder nav={[...mainNav, { label: 'Setup', items: setupNav.flatMap((g) => g.items) }]} onClose={() => setFinding(false)} />}
    </div>
  )
}
