/**
 * @page InstitutionAudit
 * @route /audit
 * @access protected — all roles (read-only)
 * @description
 *   Immutable audit log for all institution-level events. Append-only,
 *   WORM-compliant, FSC Mauritius reportable. No updates or deletes
 *   are permitted at the database level (RLS enforces this).
 *
 *   All events as a list (search, filters, sorting, CSV export), and a report per person.
 *
 * @dataSource useAuditEvents → audit_events, newest first, up to 500
 *
 * @compliance
 *   FSC Mauritius financial services regulations require a minimum
 *   7-year retention period on all transaction audit records.
 *   Ficium platform enforces this at the database level.
 *
 * @owner Ficium Engineering
 * @lastReviewed 2025-08
 */

import { locale } from "@/shared/lib/market";
import { useState } from "react";
import { ScrollText, Download, X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAuditEvents } from "@/institution/hooks/useInstitution";
import { portalApi } from "@/shared/lib/portalApi";
import type { AuditEvent, InstitutionUser, MemberAuditReport, LoginEvent, PortalActionEvent, GovernanceEvent } from "@/institution/types/institution";
import { SectionHeader, StatusBadge, EmptyState, SkeletonCard, Btn, inputCls } from "@/institution/components/primitives";
import { SectionTabs } from "@/shared/components/SectionTabs";
import { useUrlTab } from "@/shared/lib/useUrlTab";
import { DataList, Sub, optionsFrom, type Column } from "@/shared/ui/list/DataList";
import { PageFrame } from "@/shared/components/PageFrame"

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function fmtDate(iso: string | null | undefined): { date: string; time: string } {
  if (!iso) return { date: "—", time: "—" };
  const d = new Date(iso);
  if (isNaN(d.getTime())) return { date: "—", time: "—" };
  return {
    date: d.toLocaleDateString(locale(), { day: "2-digit", month: "short", year: "numeric" }),
    time: d.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
  };
}

function exportCSV(events: AuditEvent[], filename: string) {
  const headers = ["Timestamp (UTC)", "Event", "Category", "Resource", "Resource ID", "Actor role", "Outcome", "Note"];
  const rows = events.map((e) => [
    new Date(e.created_at).toISOString(),
    e.event_label,
    e.action_category ?? "",
    e.resource_type ?? "",
    e.resource_id   ?? "",
    e.actor_role    ?? "system",
    e.outcome,
    e.outcome_note  ?? "",
  ]);
  const csv = [headers, ...rows]
    .map((row) => row.map((v) => JSON.stringify(v)).join(","))
    .join("\n");
  const a = document.createElement("a");
  a.href     = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

// ─────────────────────────────────────────────────────────────────────────────
// AuditEventDrawer — slide-over detail panel
// ─────────────────────────────────────────────────────────────────────────────

function JsonDiff({
  label,
  before,
  after,
}: {
  label: string;
  before: Record<string, unknown> | null | undefined;
  after:  Record<string, unknown> | null | undefined;
}) {
  if (!before && !after) return null;

  // Collect all keys from both sides
  const allKeys = Array.from(
    new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])
  ).sort();

  return (
    <div className="space-y-1">
      <p className="text-[13px] font-semibold text-muted mb-2">{label}</p>
      <div className="rounded-xl border border-line overflow-hidden text-[13px] font-mono">
        {/* Header row */}
        <div className="grid grid-cols-3 bg-ink/3 border-b border-line">
          <div className="px-3 py-1.5 text-[13px] font-semibold text-muted">Field</div>
          <div className="px-3 py-1.5 text-[13px] font-semibold text-amber-700 border-l border-line">Before</div>
          <div className="px-3 py-1.5 text-[13px] font-semibold text-emerald-700 border-l border-line">After</div>
        </div>
        {allKeys.map((key) => {
          const bVal = before?.[key];
          const aVal = after?.[key];
          const changed = JSON.stringify(bVal) !== JSON.stringify(aVal);
          return (
            <div
              key={key}
              className={`grid grid-cols-3 border-b border-line last:border-0 ${changed ? "bg-amber-50/40" : ""}`}
            >
              <div className="px-3 py-1.5 text-muted truncate">{key}</div>
              <div className={`px-3 py-1.5 border-l border-line truncate ${changed ? "text-amber-700 line-through opacity-70" : "text-ink"}`}>
                {bVal !== undefined ? String(bVal) : <span className="text-muted/50 italic">—</span>}
              </div>
              <div className={`px-3 py-1.5 border-l border-line truncate ${changed ? "text-emerald-700 font-semibold" : "text-ink"}`}>
                {aVal !== undefined ? String(aVal) : <span className="text-muted/50 italic">—</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AuditEventDrawer({
  event,
  onClose,
}: {
  event: AuditEvent | null;
  onClose: () => void;
}) {
  if (!event) return null;

  const { date, time } = fmtDate(event.created_at);
  const hasChanges = event.state_before || event.state_after;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-ink/20 z-40 transition-opacity"
        onClick={onClose}
        aria-hidden
      />

      {/* Drawer */}
      <aside className="fixed right-0 top-0 h-full w-full max-w-[480px] bg-white z-50 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between px-6 py-5 border-b border-line">
          <div>
            <p className="text-[13px] font-semibold text-muted mb-1">Audit event</p>
            <code className="text-[13px] font-semibold text-ink">
              {event.event_label || "—"}
            </code>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-ink/5 transition-colors mt-0.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">

          {/* Core metadata grid */}
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: "Date",      value: date },
              { label: "Time",      value: time },
              { label: "Outcome",   value: <StatusBadge status={event.outcome} /> },
              { label: "Category",  value: event.action_category?.replace(/_/g, " ").replace(/\./g, " › ") ?? "—" },
              { label: "Actor role", value: event.actor_role ?? "system" },
              { label: "Actor IP",  value: event.actor_ip ? <code className="font-mono text-[13px]">{event.actor_ip}</code> : "—" },
              { label: "Resource",  value: event.resource_type ?? "—" },
              { label: "Resource label", value: event.resource_label ?? "—" },
              { label: "Resource ID", value: event.resource_id
                ? <code className="font-mono text-[13px] text-muted break-all">{event.resource_id}</code>
                : "—"
              },
              { label: "Event ID",  value: <code className="font-mono text-[13px] text-muted break-all">{event.id}</code> },
            ].map(({ label, value }) => (
              <div key={label} className="bg-ink/2 rounded-xl p-3">
                <p className="text-[13px] font-semibold text-muted mb-1">{label}</p>
                <div className="text-[13px] text-ink">{value}</div>
              </div>
            ))}
          </div>

          {/* Outcome note */}
          {event.outcome_note && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
              <p className="text-[13px] font-semibold text-amber-700 mb-1">Note</p>
              <p className="text-[13px] text-amber-800">{event.outcome_note}</p>
            </div>
          )}

          {/* Change diff */}
          {hasChanges ? (
            <JsonDiff
              label="Changes made"
              before={event.state_before}
              after={event.state_after}
            />
          ) : (
            <div className="bg-ink/2 border border-line rounded-xl px-4 py-6 text-center">
              <p className="text-[13px] text-muted">No field-level change data recorded for this event.</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-line bg-ink/1.5">
          <p className="text-[13px] text-muted font-mono">
            Can’t be changed or deleted. Kept for 7 years.
          </p>
        </div>
      </aside>
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Page — thin orchestrator
// ─────────────────────────────────────────────────────────────────────────────

const words = (v: string) => { const t = v.replace(/[._]/g, " "); return t.charAt(0).toUpperCase() + t.slice(1); };
const When = ({ iso }: { iso: string | null | undefined }) => { const { date, time } = fmtDate(iso); return <span className="whitespace-nowrap">{date}<span className="text-muted">, {time}</span></span>; };

/** What one person did: sign-ins, actions and approvals. */
function PersonReport() {
  const [selected, setSelected] = useState("");
  const [tab, setTab] = useState<"logins" | "actions" | "governance">("logins");
  const { data: members = [] } = useQuery<Pick<InstitutionUser, "id" | "full_name" | "email">[]>({
    queryKey: ["institution", "members"], queryFn: () => portalApi.get("/members"), staleTime: 30_000,
  });
  const { data: report, isLoading } = useQuery<MemberAuditReport>({
    queryKey: ["institution", "member-audit", selected], queryFn: () => portalApi.get(`/members/${selected}/audit?limit=100`),
    enabled: !!selected, staleTime: 30_000,
  });
  return (
    <div className="space-y-6">
      <label className="block max-w-sm"><span className="block text-[13px] font-semibold text-ink mb-1.5">Person</span>
        <select value={selected} onChange={(e) => { setSelected(e.target.value); setTab("logins"); }} className={inputCls}>
          <option value="">Choose a person…</option>
          {members.map((m) => <option key={m.id} value={m.id}>{m.full_name ? `${m.full_name}, ${m.email}` : m.email}</option>)}
        </select>
      </label>
      {!selected && <EmptyState icon={ScrollText} title="Choose a person" description="You'll see when they signed in, what they did and what they approved." />}
      {selected && isLoading && <SkeletonCard />}
      {selected && report && (
        <div>
          <SectionTabs idPrefix="person" label="Report" active={tab} onChange={setTab} tabs={[
            { key: "logins", label: "Sign-ins", badge: report.logins.length || undefined },
            { key: "actions", label: "Actions", badge: report.actions.length || undefined },
            { key: "governance", label: "Approvals", badge: report.governance.length || undefined },
          ]} />
          <div role="tabpanel" id={`person-panel-${tab}`} aria-labelledby={`person-tab-${tab}`} className="mt-5">
            {tab === "logins" && <DataList id="person-logins" label="Sign-ins" items={report.logins} rowKey={(l) => l.id}
              search={(l) => `${l.ip ?? ""} ${l.city ?? ""} ${l.country ?? ""}`} searchHint="Search address or place"
              filters={[{ key: "outcome", label: "Outcome", options: optionsFrom(report.logins, (l: LoginEvent) => l.outcome, words), test: (l, v) => l.outcome === v }]}
              columns={[
                { key: "when", label: "When", sort: (l) => l.occurred_at, cell: (l) => <When iso={l.occurred_at} /> },
                { key: "outcome", label: "Outcome", sort: (l) => l.outcome, cell: (l) => <><StatusBadge status={l.outcome} />{l.failure_reason && <Sub>{l.failure_reason}</Sub>}</> },
                { key: "ip", label: "Address", cell: (l) => l.ip ?? "—" },
                { key: "place", label: "Place", cell: (l) => [l.city, l.country].filter(Boolean).join(", ") || "—" },
                { key: "device", label: "Device", cell: (l) => l.user_agent?.split(" ")[0] ?? "—" },
              ]} empty={<EmptyState title="No sign-ins recorded" />} />}
            {tab === "actions" && <DataList id="person-actions" label="Actions" items={report.actions} rowKey={(a) => a.id}
              search={(a) => `${a.action ?? ""} ${a.resource_type ?? ""} ${a.resource_label ?? ""}`} searchHint="Search actions"
              filters={[{ key: "outcome", label: "Outcome", options: optionsFrom(report.actions, (a: PortalActionEvent) => a.outcome, words), test: (a, v) => a.outcome === v }]}
              columns={[
                { key: "action", label: "Action", sort: (a) => a.action, cell: (a) => words(a.action ?? "—") },
                { key: "what", label: "On", cell: (a) => <>{words(a.resource_type ?? "—")}{a.resource_label && <Sub>{a.resource_label}</Sub>}</> },
                { key: "when", label: "When", sort: (a) => a.occurred_at, cell: (a) => <When iso={a.occurred_at} /> },
                { key: "outcome", label: "Outcome", sort: (a) => a.outcome, cell: (a) => <StatusBadge status={a.outcome} /> },
                { key: "ip", label: "Address", cell: (a) => a.actor_ip ?? "—" },
              ]} empty={<EmptyState title="No actions recorded" />} />}
            {tab === "governance" && <DataList id="person-approvals" label="Approvals" items={report.governance} rowKey={(g) => g.id}
              search={(g) => `${g.category ?? ""} ${g.resource_type ?? ""} ${g.resource_label ?? ""}`} searchHint="Search requests"
              filters={[{ key: "status", label: "Status", options: optionsFrom(report.governance, (g: GovernanceEvent) => g.status, words), test: (g, v) => g.status === v }]}
              columns={[
                { key: "what", label: "Request", sort: (g) => g.category, cell: (g) => <>{words(g.category ?? "—")}{g.resource_label && <Sub>{g.resource_label}</Sub>}</> },
                { key: "part", label: "Their part", sort: (g) => (g.maker_role != null ? 0 : 1), cell: (g) => (g.maker_role != null ? "Asked" : "Decided") },
                { key: "status", label: "Status", sort: (g) => g.status, cell: (g) => <StatusBadge status={g.status} /> },
                { key: "when", label: "When", sort: (g) => g.created_at, cell: (g) => <When iso={g.created_at} /> },
              ]} empty={<EmptyState title="No approvals recorded" />} />}
          </div>
        </div>
      )}
    </div>
  );
}

/** The API gives at most this many of the latest events. */
const MOST = 500;
const COLUMNS: Column<AuditEvent>[] = [
  { key: "event", label: "Event", sort: (e) => e.event_label, cell: (e) => <>{words(e.event_label)}{e.outcome_note && <Sub>{e.outcome_note}</Sub>}</> },
  { key: "resource", label: "On", sort: (e) => e.resource_type, cell: (e) => <>{words(e.resource_type ?? "—")}{e.resource_label && <Sub>{e.resource_label}</Sub>}</> },
  { key: "by", label: "By", sort: (e) => e.actor_role, cell: (e) => words(e.actor_role ?? "system") },
  { key: "outcome", label: "Outcome", sort: (e) => e.outcome, cell: (e) => <StatusBadge status={e.outcome} /> },
  { key: "when", label: "When", sort: (e) => e.created_at, cell: (e) => <When iso={e.created_at} /> },
];

export default function InstitutionAudit() {
  const [tab, setTab] = useUrlTab(["log", "person"] as const);
  const [limit, setLimit] = useState(200);
  const [open, setOpen] = useState<AuditEvent | null>(null);
  const { data: events = [], isLoading, isFetching } = useAuditEvents(limit);
  const area = (e: AuditEvent) => (e.action_category ? e.action_category.split(".")[0]! : null);

  return (
    <PageFrame>
      <AuditEventDrawer event={open} onClose={() => setOpen(null)} />
      <SectionHeader title="Audit log" subtitle="Everything that happened in your bank's portal. Nothing here can be changed or deleted, and it is kept for 7 years."
        actions={tab === "log" && <Btn variant="secondary" icon={Download} disabled={!events.length}
          onClick={() => exportCSV(events, `ficium-audit-${new Date().toISOString().slice(0, 10)}.csv`)}>Export loaded events</Btn>} />
      <SectionTabs idPrefix="audit" label="Audit log" active={tab} onChange={setTab} tabs={[{ key: "log", label: "All events" }, { key: "person", label: "By person" }]} />
      <div role="tabpanel" id={`audit-panel-${tab}`} aria-labelledby={`audit-tab-${tab}`} className="mt-5">
        {tab === "person" ? <PersonReport /> : (
          <DataList id="audit" label="Events" items={events} loading={isLoading} rowKey={(e) => e.id} columns={COLUMNS} onOpen={setOpen}
            search={(e) => `${e.event_label} ${e.resource_type ?? ""} ${e.resource_label ?? ""} ${e.actor_role ?? ""} ${e.action_category ?? ""} ${e.outcome_note ?? ""}`} searchHint="Search events"
            filters={[
              { key: "area", label: "Area", options: optionsFrom(events, area, words), test: (e, v) => area(e) === v },
              { key: "outcome", label: "Outcome", options: optionsFrom(events, (e) => e.outcome, words), test: (e, v) => e.outcome === v },
              { key: "by", label: "By", options: optionsFrom(events, (e) => e.actor_role ?? "system", words), test: (e, v) => (e.actor_role ?? "system") === v },
              { key: "when", label: "When", options: [{ value: "1", label: "Last day" }, { value: "7", label: "Last 7 days" }, { value: "30", label: "Last 30 days" }], test: (e, v) => Date.now() - new Date(e.created_at).getTime() < Number(v) * 86_400_000 },
            ]}
            empty={<EmptyState icon={ScrollText} title="Nothing recorded yet" description="Events appear here as things happen." />}
            footer={events.length >= limit && (
              <div className="pt-4 text-center">{limit < MOST && <Btn variant="secondary" size="sm" loading={isFetching} onClick={() => setLimit(MOST)}>Load older events</Btn>}
                <p className="text-[13px] text-muted mt-2">Search and filters cover the latest {events.length} events.</p></div>
            )} />
        )}
      </div>
    </PageFrame>
  );
}
