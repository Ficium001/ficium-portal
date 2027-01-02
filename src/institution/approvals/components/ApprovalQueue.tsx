/**
 * One approval queue: what waits for a second person, and what happened to the rest.
 *
 * Offers to clients and Team and setup are the same list with different words. A request opens in
 * place and shows exactly what it changes; Approve and Reject are only there, beside the change, so
 * nobody decides without seeing it. Your own requests can't be decided by you (the database refuses
 * it too, db/040). Expired is its own state: it can no longer be approved.
 *
 * Data: GET /approvals/queue?scope&state (paged), GET /approvals/queue/counts.
 */
import { useState, type ReactNode } from "react";
import { CheckCircle, Clock } from "lucide-react";
import { useApprovalQueue, useApprovalQueueCounts, useApproveAction, useRejectAction } from "@/institution/hooks/useInstitution";
import type { ApprovalQueueState, PendingAction } from "@/institution/types/institution";
import ChangeTable, { hasChange } from "@/institution/components/ChangeTable";
import { Btn, EmptyState, InlineAlert, SectionHeader, StatusBadge, inputCls } from "@/institution/components/primitives";
import { PageFrame } from "@/shared/components/PageFrame";
import { SectionTabs } from "@/shared/components/SectionTabs";
import { formatDistanceToNow, formatRate } from "@/shared/lib/format";
import { DataList, Sub, optionsFrom, type Column } from "@/shared/ui/list/DataList";

export type ActionMeta = Record<string, { label: string; risk: "low" | "medium" | "high" }>;
interface Queue {
  scope: "bids" | "internal"; title: string; subtitle: string; meta: ActionMeta;
  /** More about a request, under what it changes. */
  extra?: (action: PendingAction) => ReactNode;
  /** After an approval took effect, e.g. to send the invitation. */
  onApproved?: (action: PendingAction) => void;
}

const STATES: ApprovalQueueState[] = ["pending", "expired", "approved", "rejected"];
const STATE_LABEL: Record<ApprovalQueueState, string> = { pending: "Pending", expired: "Expired", approved: "Authorised", rejected: "Rejected" };
const EMPTY: Record<ApprovalQueueState, { title: string; description: string }> = {
  pending:  { title: "Nothing is waiting", description: "Requests that need a second person appear here." },
  expired:  { title: "Nothing expired", description: "Requests nobody decided before their deadline appear here." },
  approved: { title: "Nothing authorised yet", description: "Approved requests appear here." },
  rejected: { title: "Nothing rejected", description: "Rejected requests appear here, with the reason." },
};
const PAGE_SIZE = 50;
const SOON = 4 * 3_600_000;
const left = (a: PendingAction) => new Date(a.expires_at).getTime() - Date.now();
const urgent = (a: PendingAction) => left(a) > 0 && left(a) < SOON;
const plain = (category: string) => category.replace(/[._]/g, " ");
/** It waits for me. An older API says only what is my own. */
const forMe = (a: PendingAction) => a.can_decide ?? !a.is_mine;

/** For a request recorded before changes were described: its own fields, without internal ids. */
function RawFields({ action }: { action: PendingAction }) {
  const skip = new Set(["id", "institution_id", "submitted_via"]);
  const rows = Object.entries(action.payload as Record<string, unknown>).filter(([k, v]) => !skip.has(k) && v != null && typeof v !== "object");
  if (!rows.length) return <p className="text-[13.5px] text-muted">No details were recorded for this request.</p>;
  return (
    <dl className="grid sm:grid-cols-[max-content_1fr] gap-x-8 gap-y-1.5 text-[13.5px]">
      {rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted first-letter:uppercase">{plain(k)}</dt><dd className="font-semibold text-ink wrap-break-word">{k === "rate" && typeof v === "number" ? formatRate(v) : String(v)}</dd></div>)}
    </dl>
  );
}

function Decide({ action, onApprove, onReject, busy, error }: {
  action: PendingAction; onApprove: () => void; onReject: (note: string) => void; busy: "approve" | "reject" | null; error?: string;
}) {
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  if (!forMe(action)) return (
    <p className="text-[13.5px] text-muted">{action.is_mine ? "Waiting for a second approver. You can't approve your own action." : "A checker or the head of the department that has this request decides on it."}</p>
  );
  return (
    <div>
      {rejecting ? (
        <div className="flex flex-wrap items-center gap-2">
          <input autoFocus value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why? The person who asked sees this." aria-label="Rejection reason" className={`${inputCls} flex-1 basis-64 max-w-md`} />
          <Btn variant="danger" size="sm" disabled={!note.trim()} loading={busy === "reject"} onClick={() => onReject(note.trim())}>Confirm reject</Btn>
          <Btn variant="ghost" size="sm" onClick={() => { setRejecting(false); setNote(""); }}>Cancel</Btn>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <Btn size="sm" loading={busy === "approve"} disabled={busy !== null} onClick={onApprove}>Approve</Btn>
          <Btn variant="secondary" size="sm" disabled={busy !== null} onClick={() => setRejecting(true)}>Reject</Btn>
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-[13.5px] text-red-700">{error}</p>}
    </div>
  );
}

function When({ a, state }: { a: PendingAction; state: ApprovalQueueState }) {
  if (state === "pending") return <span className={urgent(a) ? "font-semibold text-red-700" : ""}>{formatDistanceToNow(a.expires_at)}</span>;
  if (state === "expired") return <>Expired {formatDistanceToNow(a.expires_at)}</>;
  return <>{formatDistanceToNow(a.checked_at ?? a.created_at)}</>;
}

export function ApprovalQueue({ scope, title, subtitle, meta, extra, onApproved }: Queue) {
  const [state, setState] = useState<ApprovalQueueState>("pending");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const { data: counts } = useApprovalQueueCounts(scope);
  const { data, isLoading } = useApprovalQueue(scope, state, limit);
  const approve = useApproveAction();
  const reject = useRejectAction();

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const label = (a: PendingAction) => meta[a.action_category]?.label ?? plain(a.action_category);
  const asker = (a: PendingAction) => (a.is_mine ? "You" : a.maker_name ?? plain(a.maker_role ?? "A colleague"));
  const soon = state === "pending" ? items.filter((a) => forMe(a) && urgent(a)).length : 0;
  // What you can decide first, then the soonest deadline.
  const shown = state === "pending" ? [...items].sort((a, b) => Number(forMe(b)) - Number(forMe(a)) || left(a) - left(b)) : items;

  const columns: Column<PendingAction>[] = [
    { key: "what", label: "Request", sort: label, cell: (a) => <>{label(a)}{a.resource_label && <Sub>{a.resource_label}</Sub>}</> },
    { key: "by", label: "Asked by", sort: asker, cell: (a) => <span className="inline-block first-letter:uppercase">{asker(a)}</span> },
    { key: "asked", label: "Asked", sort: (a) => a.initiated_at, cell: (a) => formatDistanceToNow(a.initiated_at) },
    { key: "when", label: state === "pending" ? "Expires" : state === "expired" ? "Deadline" : "Decided", sort: (a) => (state === "pending" || state === "expired" ? a.expires_at : a.checked_at ?? a.created_at), cell: (a) => <When a={a} state={state} /> },
    { key: "state", label: "Status", sort: (a) => Number(!forMe(a)), cell: (a) => state !== "pending" ? <StatusBadge status={state} label={STATE_LABEL[state]} />
      : forMe(a) ? <StatusBadge status="pending" label="Needs your decision" /> : <StatusBadge status="draft" label="Waiting on others" /> },
  ];

  const detail = (a: PendingAction) => {
    const mine = <T extends { actionId: string }>(m: { variables?: T }) => m.variables?.actionId === a.id;
    const error = (mine(approve) && (approve.error as Error | null)?.message) || (mine(reject) && (reject.error as Error | null)?.message) || undefined;
    return (
      <div className="space-y-5 max-w-[860px]">
        {meta[a.action_category]?.risk === "high" && state === "pending" && <p className="text-[13.5px] text-amber-900">This changes who or what can act for your bank. Read it carefully.</p>}
        {hasChange(a) ? <ChangeTable action={a} decided={state === "approved" || state === "rejected"} /> : <RawFields action={a} />}
        {extra?.(a)}
        {(state === "approved" || state === "rejected") && (
          <p className="text-[13.5px] text-ink">{STATE_LABEL[state]} by {a.checker_name ?? plain(a.checker_role ?? "a checker")}{a.checker_note ? `: ${a.checker_note}` : "."}</p>
        )}
        {state === "expired" && <p className="text-[13.5px] text-muted">Nobody approved it in time. It can no longer be approved; ask again if it is still needed.</p>}
        {state === "pending" && (
          <Decide action={a} error={error}
            busy={approve.isPending && mine(approve) ? "approve" : reject.isPending && mine(reject) ? "reject" : null}
            onApprove={() => approve.mutate({ actionId: a.id }, { onSuccess: () => onApproved?.(a) })}
            onReject={(note) => reject.mutate({ actionId: a.id, note })} />
        )}
      </div>
    );
  };

  const id = `approvals-${scope}`;
  return (
    <PageFrame>
      <SectionHeader title={title} subtitle={subtitle} />
      {soon > 0 && <div className="mb-4"><InlineAlert variant="warning"><strong>{soon} {soon === 1 ? "request expires" : "requests expire"}</strong> within 4 hours.</InlineAlert></div>}
      <SectionTabs idPrefix={id} label="Approval status" active={state} onChange={(k) => { setState(k); setLimit(PAGE_SIZE); }}
        // Pending counts only what you can decide; the rest are plain totals.
        tabs={STATES.map((k) => ({ key: k, label: STATE_LABEL[k], badge: counts ? String(k === "pending" ? counts.needs_me : counts[k]) : undefined }))} />
      <div role="tabpanel" id={`${id}-panel-${state}`} aria-labelledby={`${id}-tab-${state}`} className="mt-5">
        <DataList key={state} id={`${id}-${state}`} label={`${STATE_LABEL[state]} requests`} items={shown} loading={isLoading} rowKey={(a) => a.id} columns={columns} expand={detail}
          search={(a) => `${label(a)} ${a.resource_label ?? ""} ${asker(a)} ${(a.change?.rows ?? []).map((r) => `${r.before ?? ""} ${r.after ?? ""}`).join(" ")}`} searchHint="Search requests"
          filters={[
            { key: "what", label: "Request", options: optionsFrom(items, label), test: (a, v) => label(a) === v },
            ...(state === "pending" ? [{ key: "who", label: "Show", options: [{ value: "me", label: "Needs your decision" }, { value: "others", label: "Waiting on others" }], test: (a: PendingAction, v: string) => forMe(a) === (v === "me") }] : []),
          ]}
          empty={<EmptyState icon={state === "expired" ? Clock : CheckCircle} {...EMPTY[state]} />}
          footer={items.length < total && (
            <div className="pt-4 text-center"><Btn variant="secondary" size="sm" onClick={() => setLimit((n) => n + PAGE_SIZE)}>Show more ({total - items.length} more)</Btn></div>
          )} />
      </div>
    </PageFrame>
  );
}
