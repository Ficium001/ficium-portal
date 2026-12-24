/**
 * Every list in the portal: search, filters, sortable columns, pages, and rows that open.
 * A row opens in place (expand), leads to its own page (href), or opens a panel (onOpen).
 * On a phone each row becomes a short card with its column names.
 */
import { Fragment, useId, useState, type MouseEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowDown, ArrowUp, ChevronDown, ChevronLeft, ChevronRight, ChevronsUpDown, Search } from 'lucide-react'
import { PAGE_SIZES, useList, type Filter, type Sort } from './useList'

export interface Column<T> {
  key: string; label: string; cell: (row: T) => ReactNode
  /** What to sort by. Without it the column can't be sorted. */
  sort?: (row: T) => string | number | null | undefined
  num?: boolean
}

interface Props<T> {
  /** Unique per list: the search, filters and page are remembered under it. */
  id: string
  label: string
  items: readonly T[]
  rowKey: (row: T) => string
  columns: Column<T>[]
  search?: (row: T) => string
  searchHint?: string
  filters?: Filter<T>[]
  initialSort?: Sort
  pageSize?: number
  expand?: (row: T) => ReactNode
  href?: (row: T) => string | undefined
  onOpen?: (row: T) => void
  /** Buttons at the end of the row that work without opening it. */
  rowActions?: (row: T) => ReactNode
  /** Shown instead of the list when there is nothing at all. */
  empty: ReactNode
  loading?: boolean
  quiet?: (row: T) => boolean
  /** Under the list, e.g. "Show older". */
  footer?: ReactNode
  /** A log the server searches and pages: every row given is shown, without a count or pages, and
   *  its SearchBox and Choices stand above it. */
  serverPaged?: boolean
}

const link = 'font-semibold text-ficium hover:underline focus-visible:outline-2 focus-visible:outline-ficium rounded-sm'
const pick = 'relative inline-flex items-center gap-1.5 h-9 pl-3 pr-7 rounded-lg border bg-white text-[13px] whitespace-nowrap shrink-0 focus-within:outline-2 focus-within:outline-ficium'
const select = 'appearance-none bg-transparent font-semibold text-ink max-w-40 outline-hidden cursor-pointer'

const arrow = <ChevronDown className="absolute right-2 w-3.5 h-3.5 text-muted pointer-events-none" aria-hidden />

/** The search above a list. onEnter: also when the box is left, for a list the server searches. */
export function SearchBox({ label, hint = 'Search', value, onChange, onEnter, maxLength = 100 }: {
  label: string; hint?: string; value: string; onChange: (v: string) => void; onEnter?: () => void; maxLength?: number
}) {
  const id = useId()
  return (
    <div className="relative w-full sm:w-64">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" aria-hidden />
      <label htmlFor={id} className="sr-only">{label}</label>
      <input id={id} type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={hint} maxLength={maxLength} autoComplete="off"
        onBlur={onEnter} onKeyDown={(e) => { if (e.key === 'Enter') onEnter?.() }}
        className="w-full h-9 pl-9 pr-3 rounded-lg border border-line bg-white text-[13.5px] text-ink placeholder:text-muted outline-hidden focus:border-ficium focus:ring-2 focus:ring-ficium/15" />
    </div>
  )
}

/** One choice above a list. Nothing chosen: all. */
export function Choice({ label, value, options, onChange }: {
  label: string; value: string; options: readonly { value: string; label: string }[]; onChange: (v: string) => void
}) {
  return (
    <label className={`${pick} ${value ? 'border-ficium bg-ficium/5' : 'border-line hover:border-ink/25'}`}>
      <span className="text-muted">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={select}>
        <option value="">All</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {arrow}
    </label>
  )
}

/** Choices side by side. On a phone they scroll sideways instead of filling the screen. */
export const Choices = ({ children }: { children: ReactNode }) => (
  <div className="flex gap-2 overflow-x-auto w-[calc(100%+2rem)] shrink-0 -mx-4 px-4 sm:mx-0 sm:px-0 sm:w-auto sm:max-w-full sm:shrink [scrollbar-width:none]">{children}</div>
)

export function DataList<T>(p: Props<T>) {
  const uid = useId()
  const navigate = useNavigate()
  const l = useList(p.id, p.items, p)
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const toggle = (k: string) => setOpen((x) => { const n = new Set(x); if (!n.delete(k)) n.add(k); return n })

  if (p.loading) {
    return (
      <div role="status" aria-label={`Loading ${p.label.toLowerCase()}`} className="border-t border-line">
        {[0, 1, 2, 3].map((n) => <div key={n} className="h-[57px] border-b border-line flex items-center gap-8"><div className="h-3.5 w-1/4 rounded bg-ink/6 animate-pulse" /><div className="h-3.5 w-1/6 rounded bg-ink/6 animate-pulse" /></div>)}
      </div>
    )
  }
  if (p.items.length === 0) return <>{p.empty}</>

  const shown = p.serverPaged ? l.rows : l.shown
  const allOpen = shown.length > 0 && shown.every((r) => open.has(p.rowKey(r)))
  const sortable = p.columns.filter((c) => c.sort)
  const opens = !!(p.expand || p.href || p.onOpen)
  // A click anywhere on the row opens it, except on something with its own action or while selecting text.
  const onRow = (e: MouseEvent, r: T) => {
    if ((e.target as HTMLElement).closest('a, button, input, select, textarea, label, summary') || window.getSelection()?.toString()) return
    const to = p.href?.(r)
    if (p.expand) toggle(p.rowKey(r)); else if (to) navigate(to); else p.onOpen?.(r)
  }

  return (
    <section aria-label={p.label}>
      {!p.serverPaged && <div className="flex flex-wrap items-center gap-2 pb-3">
        {p.search && <SearchBox label={`Search ${p.label.toLowerCase()}`} hint={p.searchHint} value={l.state.q} onChange={l.search} />}
        {(!!p.filters?.length || sortable.length > 0) && (
          <Choices>
            {(p.filters ?? []).map((f) => <Choice key={f.key} label={f.label} value={l.state.filters[f.key] ?? ''} options={f.options} onChange={(v) => l.filter(f.key, v)} />)}
            {sortable.length > 0 && (
              <label className={`${pick} border-line md:hidden`}>
                <span className="text-muted">Sort</span>
                <select value={l.state.sort ? `${l.state.sort.key} ${l.state.sort.dir}` : ''} className={select}
                  onChange={(e) => { const [key, dir] = e.target.value.split(' '); l.setSort(key ? { key, dir: dir as Sort['dir'] } : null) }}>
                  <option value="">As listed</option>
                  {sortable.flatMap((c) => [<option key={`${c.key}a`} value={`${c.key} asc`}>{c.label}, up</option>, <option key={`${c.key}d`} value={`${c.key} desc`}>{c.label}, down</option>])}
                </select>
                {arrow}
              </label>
            )}
          </Choices>
        )}
        {l.narrowed && <button type="button" className={`${link} text-[13px]`} onClick={l.clear}>Clear</button>}
        <span className="ml-auto text-[13px] text-muted tabular-nums" role="status">{l.narrowed ? `${l.rows.length} of ${p.items.length}` : p.items.length}</span>
        {p.expand && shown.length > 1 && (
          <button type="button" className={`${link} text-[13px]`} onClick={() => setOpen(allOpen ? new Set() : new Set(shown.map(p.rowKey)))}>{allOpen ? 'Collapse all' : 'Expand all'}</button>
        )}
      </div>}

      {l.rows.length === 0 ? (
        <p className="border-y border-line py-10 text-center text-[14px] text-muted">Nothing matches. <button type="button" className={link} onClick={l.clear}>Clear the search and filters</button></p>
      ) : (
        <table className="w-full block md:table border-t border-line">
          <caption className="sr-only">{p.label}</caption>
          <thead className="hidden md:table-header-group"><tr className="border-b border-line">
            {p.columns.map((c) => {
              const s = l.state.sort?.key === c.key ? l.state.sort.dir : null
              return (
                <th key={c.key} scope="col" aria-sort={s ? (s === 'asc' ? 'ascending' : 'descending') : undefined}
                  className={`px-3 first:pl-0 py-2.5 text-[13px] font-medium text-muted whitespace-nowrap ${c.num ? 'text-right' : 'text-left'}`}>
                  {c.sort ? (
                    <button type="button" onClick={() => l.toggleSort(c.key)} className="inline-flex items-center gap-1 hover:text-ink rounded-sm focus-visible:outline-2 focus-visible:outline-ficium">{c.label}
                      {s === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-ink" aria-hidden /> : s === 'desc' ? <ArrowDown className="w-3.5 h-3.5 text-ink" aria-hidden /> : <ChevronsUpDown className="w-3.5 h-3.5 opacity-40" aria-hidden />}
                    </button>
                  ) : c.label}
                </th>
              )
            })}
            {p.rowActions && <th scope="col"><span className="sr-only">Actions</span></th>}
          </tr></thead>
          <tbody className="block md:table-row-group">{shown.map((r) => {
            const k = p.rowKey(r), isOpen = open.has(k), to = p.href?.(r)
            const first = p.columns[0]!
            const title = 'text-left font-semibold text-ink'
            return (
              <Fragment key={k}>
                <tr onClick={opens ? (e) => onRow(e, r) : undefined}
                  className={`block md:table-row py-3 md:py-0 border-b border-line ${opens ? 'cursor-pointer hover:bg-rail' : ''} ${isOpen ? 'bg-rail' : ''} ${p.quiet?.(r) ? 'text-muted' : ''}`}>
                  <th scope="row" className="block md:table-cell px-3 md:first:pl-0 py-0 md:py-3 text-left align-middle text-[14px] font-semibold text-ink">
                    {p.expand ? (
                      <button type="button" aria-expanded={isOpen} aria-controls={`${uid}${k}`} onClick={() => toggle(k)} className={`${title} w-full flex items-start gap-2 rounded-sm focus-visible:outline-2 focus-visible:outline-ficium`}>
                        <ChevronRight className={`w-4 h-4 mt-0.5 shrink-0 text-muted transition-transform ${isOpen ? 'rotate-90' : ''}`} aria-hidden /><span className="min-w-0">{first.cell(r)}</span>
                      </button>
                    ) : to ? <Link to={to} className={`${title} block rounded-sm hover:text-ficium focus-visible:outline-2 focus-visible:outline-ficium`}>{first.cell(r)}</Link>
                      : p.onOpen ? <button type="button" onClick={() => p.onOpen!(r)} className={`${title} block w-full rounded-sm hover:text-ficium focus-visible:outline-2 focus-visible:outline-ficium`}>{first.cell(r)}</button>
                      : first.cell(r)}
                  </th>
                  {p.columns.slice(1).map((c) => (
                    <td key={c.key} className={`flex md:table-cell gap-3 px-3 pt-1.5 md:py-3 align-middle text-[13.5px] ${c.num ? 'md:text-right tabular-nums' : ''}`}>
                      <span className="md:hidden w-28 shrink-0 text-muted" aria-hidden>{c.label}</span><div className="min-w-0">{c.cell(r)}</div>
                    </td>
                  ))}
                  {p.rowActions && <td className="block md:table-cell px-3 md:pr-0 pt-3 md:py-2 align-middle"><div className="flex flex-wrap md:justify-end items-center gap-1.5">{p.rowActions(r)}</div></td>}
                </tr>
                {p.expand && isOpen && (
                  <tr id={`${uid}${k}`} className="block md:table-row border-b border-line bg-rail">
                    <td colSpan={p.columns.length + (p.rowActions ? 1 : 0)} className="block md:table-cell px-3 md:pl-6 pb-5 pt-1">{p.expand(r)}</td>
                  </tr>
                )}
              </Fragment>
            )
          })}</tbody>
        </table>
      )}

      {!p.serverPaged && l.rows.length > PAGE_SIZES[0]! && (
        <div className="flex items-center justify-end gap-2 pt-3 text-[13px] text-muted">
          <label className="mr-auto inline-flex items-center gap-1.5">Rows
            <select value={l.state.size} onChange={(e) => l.setSize(Number(e.target.value))} className="h-8 px-1.5 rounded-md border border-line bg-white font-semibold text-ink">{PAGE_SIZES.map((n) => <option key={n}>{n}</option>)}</select>
          </label>
          <span className="tabular-nums">{l.from + 1} to {l.from + l.shown.length} of {l.rows.length}</span>
          <button type="button" aria-label="Previous page" disabled={l.page === 1} onClick={() => l.setPage(l.page - 1)} className="p-1.5 rounded-md hover:bg-ink/5 disabled:opacity-30"><ChevronLeft className="w-4 h-4" aria-hidden /></button>
          <button type="button" aria-label="Next page" disabled={l.page === l.pages} onClick={() => l.setPage(l.page + 1)} className="p-1.5 rounded-md hover:bg-ink/5 disabled:opacity-30"><ChevronRight className="w-4 h-4" aria-hidden /></button>
        </div>
      )}
      {p.footer}
    </section>
  )
}

/** A second line under the first, for the reference or who it is about. */
export const Sub = ({ children }: { children: ReactNode }) => <span className="block text-[13px] font-normal text-muted mt-0.5">{children}</span>

/** Filter options from the values present. */
export const optionsFrom = <T,>(items: readonly T[], value: (r: T) => string | null | undefined, label: (v: string) => string = (v) => v) =>
  [...new Set(items.map(value).filter((v): v is string => !!v))].map((v) => ({ value: v, label: label(v) })).sort((a, b) => a.label.localeCompare(b.label))
