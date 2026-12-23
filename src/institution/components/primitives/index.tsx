/**
 * @module institution/components/primitives
 * @description Shared UI primitives for the Ficium Institution Portal.
 *
 * All portal pages compose from these atoms to ensure visual and
 * behavioural consistency. Adding a new primitive here, not inline
 * in a page, is the rule — this keeps pages as thin orchestrators.
 *
 * Primitives:
 *   - StatusBadge        — a dot and a word for any status
 *   - Figures            — key numbers in a row
 *   - Fold               — part of a page that folds away
 *   - SectionHeader      — page or section title block with optional actions
 *   - DataTable          — a small fixed table; records people look through use shared/ui/list/DataList
 *   - SkeletonRow        — animated loading placeholder for table rows
 *   - SkeletonCard       — animated loading placeholder for card grids
 *   - EmptyState         — zero-data callout with optional CTA
 *   - Modal              — accessible, focus-trapped overlay dialog
 *   - InlineAlert        — info / warning / success / error banner
 *   - FilterPills        — horizontal scrollable filter pill group
 *   - ConfirmModal       — two-step destructive-action confirmation
 *
 * @owner Ficium Engineering
 * @lastReviewed 2025-08
 */

import { useBodyScrollLock } from "@/shared/hooks/useBodyScrollLock";
import {
  useEffect,
  useRef,
  type ReactNode,
  type ElementType,
} from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle, ChevronRight, Info, XCircle, X } from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// StatusBadge
// ─────────────────────────────────────────────────────────────────────────────

const GOOD = "text-emerald-800 bg-emerald-600", WAIT = "text-amber-800 bg-amber-500", BAD = "text-red-700 bg-red-500",
  ON = "text-ficium bg-ficium", QUIET = "text-muted bg-ink/30";
const STATUS_TONE: Record<string, string> = {
  submitted: ON, open: ON, bidding: ON,
  accepted: GOOD, approved: GOOD, passed: GOOD, active: GOOD, success: GOOD, delivered: GOOD, completed: GOOD,
  pending: WAIT, expired: WAIT, under_review: WAIT, awaiting_approval: WAIT,
  rejected: BAD, failed: BAD, declined: BAD,
};

/** What state something is in: a coloured dot and the word. */
export function StatusBadge({ status, label }: { status: string; label?: string; size?: "xs" | "sm" }) {
  const [text, dot] = (STATUS_TONE[status] ?? QUIET).split(" ");
  const words = label ?? status.replace(/_/g, " ");
  return (
    <span className={`inline-flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap ${text}`}>
      <span className={`w-[7px] h-[7px] rounded-full shrink-0 ${dot}`} aria-hidden />
      {words.charAt(0).toUpperCase() + words.slice(1)}
    </span>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// KpiCard
// ─────────────────────────────────────────────────────────────────────────────

/** Key numbers in a row: name, figure and, if it helps, one line of context. */
export function Figures({ items, loading = false }: {
  items: { label: string; value: ReactNode; sub?: ReactNode; href?: string; alert?: boolean }[]; loading?: boolean;
}) {
  return (
    <dl className="grid grid-cols-2 lg:flex lg:divide-x divide-line border-y border-line">
      {items.map((f) => (
        <div key={f.label} className="flex-1 py-4 pr-4 lg:px-6 lg:first:pl-0">
          <dt className="text-[13px] text-muted">{f.href ? <Link to={f.href} className="hover:text-ficium hover:underline">{f.label}</Link> : f.label}</dt>
          <dd className={`mt-1 font-display text-[24px] font-semibold tabular-nums ${f.alert ? "text-amber-700" : "text-ink"}`}>
            {loading ? <span className="inline-block h-6 w-16 rounded bg-ink/6 animate-pulse" /> : f.value}
          </dd>
          {f.sub && !loading && <dd className="text-[13px] text-muted mt-0.5">{f.sub}</dd>}
        </div>
      ))}
    </dl>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SectionHeader
// ─────────────────────────────────────────────────────────────────────────────

/** The title of a page: what it is, one line about it, and what you can do here. */
export function SectionHeader({ title, subtitle, badge, actions }: {
  title: string; subtitle?: ReactNode; badge?: ReactNode; actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 mb-6">
      <div className="min-w-0">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="font-display text-[26px] font-bold text-ink">{title}</h1>
          {badge}
        </div>
        {subtitle && <p className="text-[14px] text-muted mt-1.5 max-w-[72ch]">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </header>
  );
}

/** Part of a page that folds away. */
export function Fold({ title, note, open = false, children }: { title: string; note?: ReactNode; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group/fold border-b border-line first-of-type:border-t">
      <summary className="flex items-center gap-2.5 py-3.5 cursor-pointer list-none [&::-webkit-details-marker]:hidden hover:text-ficium rounded-sm focus-visible:outline-2 focus-visible:outline-ficium">
        <ChevronRight className="w-4 h-4 text-muted transition-transform group-open/fold:rotate-90" aria-hidden />
        <span className="text-[14px] font-semibold">{title}</span>
        {note && <span className="ml-auto text-[13px] text-muted">{note}</span>}
      </summary>
      <div className="pb-5 pl-0 sm:pl-6">{children}</div>
    </details>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// DataTable
// ─────────────────────────────────────────────────────────────────────────────

/** Accessible data table with sticky header and hover rows. */
export function DataTable({
  headers,
  children,
  caption,
}: {
  headers: string[];
  children: ReactNode;
  caption?: string;
}) {
  return (
    <div className="border-y border-line">
      <div className="overflow-x-auto">
        <table className="w-full" role="grid" aria-label={caption}>
          {caption && (
            <caption className="sr-only">{caption}</caption>
          )}
          <thead>
            <tr className="border-b border-line">
              {headers.map((h) => (
                <th
                  key={h}
                  scope="col"
                  className="px-3 first:pl-0 py-2.5 text-left text-[13px] font-medium text-muted whitespace-nowrap"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </div>
  );
}

/** Single data row — use as child of DataTable's tbody. */
export function DataRow({
  children,
  onClick,
  selected = false,
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  selected?: boolean;
  className?: string;
}) {
  return (
    <tr
      className={[
        "border-b border-ink/4 transition-colors",
        onClick ? "cursor-pointer hover:bg-cream/70" : "hover:bg-cream/40",
        selected ? "bg-ficium/4" : "",
        className,
      ].join(" ")}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => e.key === "Enter" && onClick() : undefined}
    >
      {children}
    </tr>
  );
}

/** Standard <td> with consistent padding. */
export function Td({
  children,
  className = "",
}: {
  children?: ReactNode;
  className?: string;
}) {
  return (
    <td className={`px-3 first:pl-0 py-3 text-[13.5px] text-ink ${className}`}>
      {children ?? "—"}
    </td>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Skeleton loaders
// ─────────────────────────────────────────────────────────────────────────────

/** Animated skeleton row for DataTable. */
export function SkeletonRow({ cols }: { cols: number }) {
  return (
    <tr className="border-b border-ink/4" aria-hidden>
      {Array.from({ length: cols }).map((_, i) => (
        <td key={i} className="px-5 py-4">
          <div
            className={`h-3.5 bg-ink/6 rounded animate-pulse ${
              i === 0 ? "w-32" : i === cols - 1 ? "w-16" : "w-24"
            }`}
          />
        </td>
      ))}
    </tr>
  );
}

/** Animated skeleton placeholder for card grids. */
export function SkeletonCard() {
  return (
    <div
      className="bg-white rounded-xl border border-line p-5 animate-pulse"
      aria-hidden
    >
      <div className="w-8 h-8 bg-ink/6 rounded-lg mb-4" />
      <div className="h-3 w-20 bg-ink/5 rounded-sm mb-3" />
      <div className="h-7 w-16 bg-ink/8 rounded-sm mb-2" />
      <div className="h-3 w-28 bg-ink/4 rounded-sm" />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// EmptyState
// ─────────────────────────────────────────────────────────────────────────────

/** Zero-data callout, optionally with a CTA. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon?: ElementType;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center px-6 py-14 rounded-2xl border border-dashed border-line">
      {Icon && <Icon className="w-6 h-6 text-muted mb-3" aria-hidden />}
      <p className="font-semibold text-ink text-[15px] mb-1">{title}</p>
      {description && (
        <p className="text-[14px] text-muted max-w-[52ch]">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Modal
// ─────────────────────────────────────────────────────────────────────────────

/** Accessible overlay modal with focus trap and keyboard dismiss.
 *  Never taller than the screen: the title bar stays put and the content scrolls. */
export function Modal({
  open,
  onClose,
  title,
  children,
  width = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  width?: string;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useBodyScrollLock(open);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [open, onClose]);

  // Focus first focusable element on open
  useEffect(() => {
    if (!open) return;
    const el = dialogRef.current?.querySelector<HTMLElement>(
      "button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])"
    );
    el?.focus();
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 p-4"
      role="presentation"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal
        aria-labelledby="modal-title"
        className={`bg-white rounded-2xl w-full ${width} shadow-2xl max-h-[calc(100dvh-2rem)] flex flex-col overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-line shrink-0">
          <h2
            id="modal-title"
            className="font-display font-bold text-[17px] text-ink"
          >
            {title}
          </h2>
          <button
            onClick={onClose}
            aria-label="Close dialog"
            className="text-muted hover:text-ink transition-colors p-1 rounded-lg hover:bg-ink/4"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-6 py-5 flex-1 min-h-0 overflow-y-auto overscroll-contain">{children}</div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// InlineAlert
// ─────────────────────────────────────────────────────────────────────────────

const ALERT_STYLES = {
  info:    { bg: "bg-ficium/5 border-ficium/15",  text: "text-ficium",      Icon: Info          },
  warning: { bg: "bg-amber-50 border-amber-200",  text: "text-amber-900",   Icon: AlertTriangle },
  success: { bg: "bg-emerald-50 border-emerald-200", text: "text-emerald-800", Icon: CheckCircle },
  error:   { bg: "bg-red-50 border-red-200",      text: "text-red-700",     Icon: XCircle       },
};

/** Inline contextual alert banner. */
export function InlineAlert({
  variant = "info",
  children,
  onDismiss,
}: {
  variant?: keyof typeof ALERT_STYLES;
  children: ReactNode;
  onDismiss?: () => void;
}) {
  const { bg, text, Icon } = ALERT_STYLES[variant];
  return (
    <div
      role="alert"
      className={`flex items-start gap-3 border rounded-lg px-4 py-3 ${bg}`}
    >
      <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${text}`} aria-hidden />
      <div className={`text-[13.5px] flex-1 ${text}`}>{children}</div>
      {onDismiss && (
        <button
          onClick={onDismiss}
          aria-label="Dismiss"
          className={`shrink-0 hover:opacity-70 transition-opacity ${text}`}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// FilterPills
// ─────────────────────────────────────────────────────────────────────────────

/** Horizontal scrollable filter pill group. */
export function FilterPills<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Filter"
      className="inline-flex max-w-full overflow-x-auto rounded-lg border border-line bg-rail p-0.5 [scrollbar-width:none]"
    >
      {options.map((opt) => (
        <button
          key={opt.key}
          role="tab"
          aria-selected={value === opt.key}
          onClick={() => onChange(opt.key)}
          className={[
            "text-[13px] px-3 h-8 rounded-md whitespace-nowrap focus-visible:outline-2 focus-visible:outline-ficium",
            value === opt.key
              ? "bg-white text-ink font-semibold shadow-sm"
              : "text-muted font-medium hover:text-ink",
          ].join(" ")}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// ConfirmModal
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Two-step destructive-action modal.
 * Requires typing a confirmation phrase or optional note before proceeding.
 */
export function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  variant = "danger",
  notePlaceholder,
  noteRequired = false,
  isPending = false,
  note,
  onNoteChange,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  variant?: "danger" | "warning";
  notePlaceholder?: string;
  noteRequired?: boolean;
  isPending?: boolean;
  note?: string;
  onNoteChange?: (v: string) => void;
}) {
  const btnCls =
    variant === "danger"
      ? "bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white"
      : "bg-ink hover:bg-ink/85 disabled:opacity-50 text-white";

  const disabled = (noteRequired && !note?.trim()) || isPending;

  return (
    <Modal open={open} onClose={onClose} title={title}>
      {description && (
        <p className="text-[13px] text-muted mb-4">{description}</p>
      )}
      {notePlaceholder !== undefined && (
        <textarea
          value={note ?? ""}
          onChange={(e) => onNoteChange?.(e.target.value)}
          rows={3}
          placeholder={notePlaceholder}
          aria-label="Reason"
          className="w-full bg-white border border-ink/12 rounded-xl px-4 py-3 text-[13px] outline-hidden focus:border-ficium focus:ring-2 focus:ring-ficium/20 resize-none mb-4 font-body"
        />
      )}
      <div className="flex gap-3 pt-1">
        <button
          onClick={onConfirm}
          disabled={disabled}
          className={`flex-1 font-bold py-2.5 rounded-xl text-[13px] transition-colors ${btnCls}`}
        >
          {isPending ? (
            <span className="flex items-center justify-center gap-2">
              <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              Processing…
            </span>
          ) : (
            confirmLabel
          )}
        </button>
        <button
          onClick={onClose}
          className="px-5 text-[13px] font-semibold text-muted border border-ink/10 rounded-xl hover:bg-ink/3 transition-colors"
        >
          Cancel
        </button>
      </div>
    </Modal>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Btn — primary action button
// ─────────────────────────────────────────────────────────────────────────────

/** Standard action button. */
export function Btn({
  children,
  onClick,
  disabled = false,
  loading = false,
  variant = "primary",
  size = "md",
  icon: Icon,
  type = "button",
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
  icon?: ElementType;
  type?: "button" | "submit";
  className?: string;
}) {
  const base =
    "inline-flex items-center justify-center gap-2 font-semibold rounded-lg whitespace-nowrap transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ficium";
  const sizes = { sm: "px-3 h-8.5 text-[13px]", md: "px-4 h-10 text-[14px]" };
  const variants = {
    primary:   "bg-ficium hover:bg-ficium-deep text-white",
    secondary: "bg-white border border-line text-ink hover:border-ink/30",
    ghost:     "bg-transparent text-muted hover:text-ink hover:bg-ink/4",
    danger:    "bg-red-600 hover:bg-red-700 text-white",
  };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
    >
      {loading ? (
        <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
      ) : (
        Icon && <Icon className="w-3.5 h-3.5" aria-hidden />
      )}
      {children}
    </button>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Input / Label — consistent form controls
// ─────────────────────────────────────────────────────────────────────────────

export function FormField({
  label,
  hint,
  required = false,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div>
      <label className="block text-[13px] font-semibold text-ink mb-1.5">
        {label}
        {required && <span className="text-red-500 ml-0.5" aria-hidden>*</span>}
      </label>
      {children}
      {hint && <p className="text-[13px] text-muted mt-1">{hint}</p>}
    </div>
  );
}

export const inputCls =
  "w-full bg-white border border-ink/15 rounded-lg px-3 py-2 text-[14px] text-ink outline-hidden focus:border-ficium focus:ring-2 focus:ring-ficium/20 transition-all font-body placeholder:text-muted/60";

// ─────────────────────────────────────────────────────────────────────────────
// MonoRef — monospaced reference / ID display
// ─────────────────────────────────────────────────────────────────────────────

export function MonoRef({
  value,
  short = true,
}: {
  value: string;
  short?: boolean;
}) {
  const display = short ? `${value.slice(0, 8)}…` : value;
  return (
    <code
      title={value}
      className="text-[13px] font-mono bg-ink/4 px-2 py-0.5 rounded-lg text-muted"
    >
      {display}
    </code>
  );
}
