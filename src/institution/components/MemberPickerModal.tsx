// =============================================================
// Ficium Portal — Member picker modal
//
// Searchable popup for selecting a specific institution member by
// name/email, instead of asking the caller to type a raw UUID.
// onSelect gives the person: committees and covers are kept by their
// auth_user_id (their login identity), not by institution.member.id.
// =============================================================
import { useMemo, useState } from 'react'
import { Search, X, User as UserIcon } from 'lucide-react'
import { inWords, nameOf, useActivePeople, type Person } from '@/institution/departments/departments'
import { useBodyScrollLock } from '@/shared/hooks/useBodyScrollLock'

type SignsIn = Person & { auth_user_id: string }

interface MemberPickerModalProps {
  open: boolean
  onClose: () => void
  onSelect: (member: SignsIn) => void
  title?: string
  /** auth_user_ids to hide from the results (e.g. people already on the committee) */
  excludeAuthUserIds?: string[]
}

export function MemberPickerModal({
  open,
  onClose,
  onSelect,
  title = 'Select a person',
  excludeAuthUserIds = [],
}: MemberPickerModalProps) {
  const [query, setQuery] = useState('')
  const { data: members = [], isLoading } = useActivePeople()
  useBodyScrollLock(open)

  const excluded = useMemo(() => new Set(excludeAuthUserIds), [excludeAuthUserIds])

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    return members
      .filter((m): m is SignsIn => !!m.auth_user_id && !excluded.has(m.auth_user_id))
      .filter((m) => {
        if (!q) return true
        return `${m.full_name ?? ''} ${m.email} ${m.departments.map((d) => d.name).join(' ')}`.toLowerCase().includes(q)
      })
      .sort((a, b) => nameOf(a).localeCompare(nameOf(b)))
  }, [members, query, excluded])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 bg-ink/50 backdrop-blur-xs flex items-start justify-center z-50 p-4 pt-[min(6rem,8dvh)]"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal
        aria-labelledby="member-picker-title"
        className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden max-h-[calc(100dvh-7rem)] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-line shrink-0">
          <h2 id="member-picker-title" className="font-semibold text-ink text-[15px]">
            {title}
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="text-muted hover:text-ink p-1 rounded-lg hover:bg-ink/[0.04]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-5 pt-3 shrink-0">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, email or department"
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-ink/[0.1] text-[13px] outline-none focus:border-ficium/40"
            />
          </div>
        </div>

        <div className="max-h-80 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2 mt-1">
          {isLoading && (
            <p className="px-3 py-6 text-center text-[13px] text-muted">Loading members…</p>
          )}

          {!isLoading && results.length === 0 && (
            <p className="px-3 py-6 text-center text-[13px] text-muted">
              {query ? 'No matching members.' : 'No active members found.'}
            </p>
          )}

          {results.map((m) => (
            <button
              key={m.id}
              onClick={() => {
                onSelect(m)
                setQuery('')
                onClose()
              }}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left hover:bg-ink/[0.04] transition-colors"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ficium/8 text-ficium">
                <UserIcon size={14} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-medium text-ink truncate">
                  {nameOf(m)}
                </span>
                <span className="block text-[13px] text-muted truncate">{m.departments.map(inWords).join(', ') || (m.is_admin ? 'Administrator' : m.email)}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
