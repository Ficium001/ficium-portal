/** Ctrl K: type a few letters of a page, or of what it is about. */
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, X } from 'lucide-react'
import { findPages, type NavGroup } from '@/app/registry/nav'
import { NavIcon } from './icons'

export function PageFinder({ nav, onClose }: { nav: readonly NavGroup[]; onClose: () => void }) {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [at, setAt] = useState(0)
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => { box.current?.showModal?.() }, [])
  const hits = findPages(nav, q).slice(0, q.trim() ? 10 : 40)
  const pick = (path?: string) => { if (path) { navigate(path); onClose() } }
  return (
    <dialog ref={box} aria-label="Find a page" onClose={onClose} onClick={(e) => { if (e.target === box.current) onClose() }}
      className="m-auto mt-[10vh] w-[min(580px,calc(100vw-24px))] rounded-2xl border border-line shadow-lift p-0 bg-white backdrop:bg-ink/40">
      <div className="flex items-center gap-3 px-4 border-b border-line">
        <Search className="w-[18px] h-[18px] text-muted shrink-0" aria-hidden />
        <input autoFocus role="combobox" aria-expanded="true" aria-controls="page-hits" aria-activedescendant={hits[at] ? `page-hit-${at}` : undefined}
          aria-label="Find a page" placeholder="Find a page, e.g. webhooks" value={q} autoComplete="off"
          className="flex-1 min-w-0 h-13 text-[16px] text-ink outline-hidden placeholder:text-muted"
          onChange={(e) => { setQ(e.target.value); setAt(0) }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setAt(Math.min(at + 1, hits.length - 1)) }
            if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(at - 1, 0)) }
            if (e.key === 'Enter') { e.preventDefault(); pick(hits[at]?.page.path) }
          }} />
        <button type="button" aria-label="Close" onClick={onClose} className="text-muted hover:text-ink p-1"><X className="w-[18px] h-[18px]" aria-hidden /></button>
      </div>
      <ul id="page-hits" role="listbox" aria-label="Pages" className="max-h-[min(420px,60vh)] overflow-y-auto p-2">
        {hits.map((h, n) => (
          <li key={h.page.path} id={`page-hit-${n}`} role="option" aria-selected={n === at}
            ref={n === at ? (el) => { el?.scrollIntoView?.({ block: 'nearest' }) } : undefined}
            onMouseMove={() => { if (at !== n) setAt(n) }} onClick={() => pick(h.page.path)}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-lg cursor-pointer text-[14.5px] ${n === at ? 'bg-ficium/9 text-ficium' : 'text-ink'}`}>
            <NavIcon name={h.page.iconKey} className="w-[17px] h-[17px] shrink-0 opacity-70" />
            <span className="flex-1 truncate">{h.page.label}</span><span className="text-[13px] text-muted">{h.group}</span>
          </li>
        ))}
        {hits.length === 0 && <li className="px-3 py-6 text-center text-[14px] text-muted">No page matches “{q}”.</li>}
      </ul>
    </dialog>
  )
}
