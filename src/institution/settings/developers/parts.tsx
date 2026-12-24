/** What the Developers pages share: filters kept in the address, and one record opened beside its log. */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Check, Copy as CopyIcon, X } from 'lucide-react'
import { Btn, inputCls } from '@/institution/components/primitives'
import { useBodyScrollLock } from '@/shared/hooks/useBodyScrollLock'
import { locale } from '@/shared/lib/market'
import { Choices, SearchBox } from '@/shared/ui/list/DataList'

/** Another Developers page, with its filters. */
export const page = (tab: string, filters: Record<string, string> = {}) =>
  `/setup?${new URLSearchParams({ section: 'institution', tab, ...filters })}`

export const when = (iso: string) => new Date(iso).toLocaleString(locale(), {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' })

export const count = (n: number, word: string) => `${n.toLocaleString(locale())} ${word}${n === 1 ? '' : 's'}`

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
export const isId = (text: string) => UUID.test(text)

/** The filters of a log. They live in the address, so a link opens the log as it was seen. */
export function useFilters<K extends string>(names: readonly K[]) {
  const [params, setParams] = useSearchParams()
  const values = Object.fromEntries(names.map((n) => [n, params.get(n) ?? ''])) as Record<K, string>
  const set = (change: Partial<Record<K, string>>) => setParams((now) => {
    const next = new URLSearchParams(now)
    for (const [name, value] of Object.entries<string | undefined>(change)) { if (value) next.set(name, value); else next.delete(name) }
    return next
  }, { replace: true })
  const none = Object.fromEntries(names.map((n) => [n, ''])) as Record<K, string>
  return { values, set, on: names.some((n) => values[n] !== ''), clear: () => set(none) }
}

/** The browser's own time for the field, UTC for the address. */
const local = (iso: string) => {
  if (!iso) return ''
  const at = new Date(iso)
  return new Date(at.getTime() - at.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

/** Search, drop-downs and a time above a log. The server searches, so it starts on Enter. */
export function LogBar({ label, hint, q, until, on, onSearch, onUntil, onClear, children }: {
  label: string; hint: string; q: string; until: string; on: boolean
  onSearch: (q: string) => void; onUntil: (iso: string) => void; onClear: () => void; children: ReactNode
}) {
  const [typed, setTyped] = useState(q)
  useEffect(() => { setTyped(q) }, [q])
  return (
    <div className="flex flex-wrap items-center gap-2 pb-3">
      <div className="w-full sm:w-auto sm:[&>div]:w-80">
        <SearchBox label={label} hint={hint} value={typed} maxLength={300}
          onChange={(v) => { setTyped(v); if (!v) onSearch('') }} onEnter={() => { if (typed.trim() !== q) onSearch(typed.trim()) }} />
      </div>
      <Choices>{children}</Choices>
      <label className="inline-flex items-center gap-2 text-[13px] text-muted">Up to
        <input type="datetime-local" value={local(until)} onChange={(e) => onUntil(e.target.value && new Date(e.target.value).toISOString())} className={`${inputCls} h-9 w-auto!`} />
      </label>
      {on && <button type="button" onClick={onClear} className="text-[13px] font-semibold text-ficium hover:underline">Clear</button>}
    </div>
  )
}

/** Text from the server with `code` in it. */
export const Words = ({ children }: { children: string }) =>
  <>{children.split('`').map((part, n) => n % 2 ? <code key={n} className="font-mono text-[0.93em]">{part}</code> : part)}</>

export function Copy({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [said, setSaid] = useState(label)
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setSaid('Copied') } catch { setSaid('Select it to copy') }
    setTimeout(() => setSaid(label), 1500)
  }
  return <Btn size="sm" variant="ghost" icon={said === 'Copied' ? Check : CopyIcon} onClick={() => void copy()}>{said}</Btn>
}

/** Something to paste elsewhere: a command, or a message as it was sent. */
export function Code({ title, children }: { title: string; children: string }) {
  return (
    <section aria-label={title}>
      <div className="flex items-center justify-between"><h3 className="text-[13.5px] font-semibold">{title}</h3><Copy text={children} /></div>
      <pre tabIndex={0} className="mt-1 rounded-lg bg-ink text-white/90 text-[12.5px] leading-relaxed font-mono p-3.5 overflow-auto max-h-80">{children}</pre>
    </section>
  )
}

/** Name and value, one under the other. */
export function Details({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="border-y border-line divide-y divide-line text-[13.5px]">
      {rows.filter(([, value]) => value).map(([name, value]) => (
        <div key={name} className="flex gap-4 py-2.5"><dt className="w-28 shrink-0 text-muted">{name}</dt><dd className="min-w-0 wrap-break-word">{value}</dd></div>
      ))}
    </dl>
  )
}

/** One record beside its log. The browser's own dialog: focus stays in it, and Escape closes it. */
export function SidePanel({ title, state, onClose, children }: { title: string; state: ReactNode; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null)
  useBodyScrollLock(true)
  useEffect(() => { box.current?.showModal?.() }, [])
  return (
    <dialog ref={box} aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === box.current) onClose() }}
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-[540px] p-0 bg-white shadow-lift backdrop:bg-ink/30">
      <div className="min-h-full px-5 sm:px-7 py-6 space-y-6">
        <header className="flex items-start justify-between gap-4">
          <div><h2 className="font-display text-[20px] font-bold text-ink">{title}</h2><div className="mt-1">{state}</div></div>
          <button type="button" aria-label="Close" onClick={onClose} className="p-1.5 -mr-1.5 rounded-md text-muted hover:text-ink hover:bg-ink/5"><X className="w-5 h-5" aria-hidden /></button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

/** Why it went wrong and what to do, before everything else. */
export function Explained({ why, fix }: { why: ReactNode; fix: ReactNode }) {
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3.5 text-[14px] text-ink space-y-3">
      <div><h3 className="text-[13px] font-semibold text-amber-900">What went wrong</h3>{why}</div>
      {fix && <div><h3 className="text-[13px] font-semibold text-amber-900">What to do</h3>{fix}</div>}
    </div>
  )
}
