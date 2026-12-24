/**
 * Webhooks (Setup › Developers): Ficium tells the bank's systems what happened.
 *
 * One administrator adds an endpoint and sees its signing secret once; a second one approves it
 * in the Inbox, and every later change to it. Pausing, resuming and deleting take one, at once.
 * What was sent, and what the endpoint answered, is on the Events page.
 * How messages are sent, signed and retried: portal-api docs/API-INTEGRATION-GUIDE.md.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { KeyRound, Pause, Pencil, Play, Plus, Send, Trash2, Webhook } from "lucide-react";
import {
  useChangeWebhook, useCreateWebhook, useDeleteWebhook, useEndOldSecret, useReplaceSecret, useResendEvents,
  useSwitchWebhook, useTestWebhook,
  useWebhookEvents, useWebhooks, type WebhookSettings,
} from "@/institution/hooks/useInstitution";
import type { InstitutionWebhook, WebhookEventInfo, WebhookTestResult } from "@/institution/types/institution";
import { formatDistanceToNow } from "@/institution/lib/utils";
import {
  Btn, ConfirmModal, EmptyState, FormField, InlineAlert, Modal, SkeletonCard, StatusBadge, inputCls,
} from "@/institution/components/primitives";
import { page } from "@/institution/settings/developers/parts";
import { SecretOnce } from "./SecretOnce";

// ─── Events ───────────────────────────────────────────────────────────────────
// New endpoints start with the marketplace and deal events; approvals and e-signature are
// opt-in, so an integration is never sent event types it was not built for.

const DEFAULT_GROUPS = new Set(["Marketplace", "Deals"]);

export function defaultEvents(catalog: WebhookEventInfo[]): string[] {
  return catalog.filter((e) => DEFAULT_GROUPS.has(e.group)).map((e) => e.key);
}

export function byGroup(catalog: WebhookEventInfo[]): [string, WebhookEventInfo[]][] {
  const groups = new Map<string, WebhookEventInfo[]>();
  for (const e of catalog) groups.set(e.group, [...(groups.get(e.group) ?? []), e]);
  return [...groups.entries()];
}

// ─── What the state means, in words ───────────────────────────────────────────

const STATUS: Record<InstitutionWebhook["status"], { badge: string; label: string }> = {
  pending:  { badge: "pending",  label: "Waiting for approval" },
  active:   { badge: "active",   label: "Active" },
  failing:  { badge: "failed",   label: "Not answering" },
  paused:   { badge: "inactive", label: "Paused" },
  rejected: { badge: "rejected", label: "Rejected" },
};

const events = (n: number) => `${n} ${n === 1 ? "event" : "events"}`;

export function explain(w: InstitutionWebhook): string | null {
  switch (w.status) {
    case "pending":
      return "Another administrator approves it in Approvals. Until then nothing is sent.";
    case "rejected":
      return `Not approved${w.rejection_note ? `: ${w.rejection_note}` : "."} Delete it and add it again to change it.`;
    case "failing":
      return `First failed ${formatDistanceToNow(w.failing_since ?? "")}. ${events(w.waiting)} waiting. We keep trying for 3 days, and send everything as soon as it answers.`;
    case "paused":
      return w.paused_reason === "failing"
        ? `Switched off after 3 days without success. ${events(w.waiting)} waiting, kept for 7 days. Send a test, then resume.`
        : `Nothing is sent. ${events(w.waiting)} waiting, kept for 7 days.`;
    default:
      return w.waiting > 0 ? `${events(w.waiting)} on the way.` : null;
  }
}

function testResult(r: WebhookTestResult): string {
  if (r.status === null) return r.answer;
  return `Your server answered ${r.status} in ${r.ms} ms${r.delivered || !r.answer ? "." : `: ${r.answer.slice(0, 200)}`}`;
}

// ─── Add or change an endpoint ────────────────────────────────────────────────

function EndpointModal({ hook, onClose, onCreated }: {
  /** The endpoint to change; none to add one. */
  hook?: InstitutionWebhook; onClose: () => void; onCreated: (secret: string) => void;
}) {
  const catalog = useWebhookEvents();
  const all = catalog.data ?? [];
  const [label, setLabel] = useState(hook?.label ?? "");
  const [url, setUrl] = useState(hook?.endpoint_url ?? "https://");
  // null = untouched: the default choice, once the catalog has loaded.
  const [picked, setPicked] = useState<string[] | null>(hook?.event_types ?? null);
  const chosen = picked ?? defaultEvents(all);
  const create = useCreateWebhook();
  const change = useChangeWebhook();
  const error = create.error ?? change.error;

  const next: WebhookSettings = { label: label.trim(), endpoint_url: url.trim(), event_types: chosen };
  const same = (a: string[], b: string[]) => [...a].sort().join() === [...b].sort().join();
  const changes: Partial<WebhookSettings> = !hook ? next : {
    ...(next.label !== hook.label && { label: next.label }),
    ...(next.endpoint_url !== hook.endpoint_url && { endpoint_url: next.endpoint_url }),
    ...(!same(chosen, hook.event_types) && { event_types: chosen }),
  };
  const ready = next.label !== "" && /^https:\/\/[^\s/]+/.test(next.endpoint_url) && chosen.length > 0
    && Object.keys(changes).length > 0;

  const submit = () => hook
    ? change.mutate({ id: hook.id, ...changes }, { onSuccess: onClose })
    : create.mutate(next, { onSuccess: (made) => { onCreated(made.signing_secret); onClose(); } });
  const toggle = (keys: string[], on: boolean) =>
    setPicked(on ? [...new Set([...chosen, ...keys])] : chosen.filter((k) => !keys.includes(k)));

  return (
    <Modal open onClose={onClose} title={hook ? "Change this endpoint" : "Add an endpoint"}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (ready) submit(); }}>
        {error && <InlineAlert variant="error">{error.message}</InlineAlert>}
        <FormField label="Name">
          <input aria-label="Name" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120}
                 placeholder="Loan origination system" className={inputCls} />
        </FormField>
        <FormField label="Address" hint="https only, with a valid certificate, reachable from the internet.">
          <input aria-label="Address" type="url" value={url} onChange={(e) => setUrl(e.target.value)}
                 placeholder="https://api.yourbank.com/ficium" className={inputCls} />
        </FormField>
        <fieldset className="space-y-3">
          <legend className="text-[13px] font-semibold text-ink">What should we tell it?</legend>
          {catalog.isLoading && <p className="text-[13px] text-muted">Loading…</p>}
          {catalog.error && <InlineAlert variant="error">{catalog.error.message}</InlineAlert>}
          {byGroup(all).map(([group, list]) => {
            const keys = list.map((e) => e.key);
            const every = keys.every((k) => chosen.includes(k));
            return (
              <div key={group}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[13px] font-semibold text-muted">{group}</span>
                  <button type="button" onClick={() => toggle(keys, !every)} className="text-[13px] font-semibold text-ficium hover:underline">
                    {every ? "None" : "All"}
                  </button>
                </div>
                {list.map((e) => (
                  <label key={e.key} className="flex items-start gap-3 py-1.5 cursor-pointer text-[13px]">
                    <input type="checkbox" className="mt-0.5 accent-ficium" checked={chosen.includes(e.key)}
                           onChange={(ev) => toggle([e.key], ev.target.checked)} />
                    <span>
                      <span className="font-semibold text-ink">{e.label}</span>{" "}
                      <code className="text-[13px] font-mono text-muted">{e.key}</code>
                      <span className="block text-muted">{e.description}</span>
                    </span>
                  </label>
                ))}
              </div>
            );
          })}
        </fieldset>
        <p className="text-[13px] text-muted">
          {hook
            ? "Another administrator approves the change in Approvals. The current settings stay in use until then."
            : "You will see the signing secret once, right after this. Sending starts when another administrator has approved it in Approvals."}
        </p>
        <div className="flex gap-3">
          <Btn type="submit" disabled={!ready} loading={create.isPending || change.isPending}>
            {hook ? "Ask for approval" : "Add endpoint"}
          </Btn>
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
        </div>
      </form>
    </Modal>
  );
}

// ─── One endpoint ─────────────────────────────────────────────────────────────

const KEEP_OLD = [
  { days: 7, label: "7 days: we sign with both" }, { days: 1, label: "1 day: we sign with both" },
  { days: 30, label: "30 days: we sign with both" }, { days: 0, label: "Stop it now: it leaked" },
];

function SecretModal({ hook, onClose, onCreated }: {
  hook: InstitutionWebhook; onClose: () => void; onCreated: (secret: string) => void;
}) {
  const [keep, setKeep] = useState(KEEP_OLD[0]!.days);
  const replace = useReplaceSecret();
  const submit = () => replace.mutate({ id: hook.id, keep_old_days: keep },
    { onSuccess: (made) => { onCreated(made.signing_secret); onClose(); } });
  return (
    <Modal open onClose={onClose} title={`New signing secret for “${hook.label}”`}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        {replace.error && <InlineAlert variant="error">{replace.error.message}</InlineAlert>}
        <FormField label="How long should the old secret keep working?"
                   hint={keep > 0 ? "Every message is signed with both, so nothing is lost while you switch."
                     : "Your system refuses our messages until it has the new secret. We keep trying for 3 days."}>
          <select aria-label="How long should the old secret keep working?" value={keep} onChange={(e) => setKeep(Number(e.target.value))} className={inputCls}>
            {KEEP_OLD.map((o) => <option key={o.days} value={o.days}>{o.label}</option>)}
          </select>
        </FormField>
        <p className="text-[13px] text-muted">It takes effect at once, without a second administrator, and is on the audit trail.</p>
        <div className="flex gap-3">
          <Btn type="submit" loading={replace.isPending}>Create the new secret</Btn>
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
        </div>
      </form>
    </Modal>
  );
}

function EndpointCard({ hook, onChange, onNewSecret }: {
  hook: InstitutionWebhook; onChange: () => void; onNewSecret?: () => void;
}) {
  const [deleting, setDeleting] = useState(false);
  const test = useTestWebhook();
  const turn = useSwitchWebhook();
  const remove = useDeleteWebhook();
  const resend = useResendEvents();
  const endOld = useEndOldSecret();
  const { badge, label } = STATUS[hook.status];
  const approved = hook.status !== "pending" && hook.status !== "rejected";
  const note = explain(hook);
  const error = test.error ?? turn.error ?? resend.error ?? endOld.error;

  return (
    <article aria-label={hook.label} className="bg-white rounded-xl border border-line overflow-hidden">
      <div className="p-5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display font-bold text-[14px] text-ink wrap-break-word">{hook.label}</h3>
            <code className="text-[13px] font-mono text-muted break-all">{hook.endpoint_url}</code>
          </div>
          <StatusBadge status={badge} label={label} size="xs" />
        </div>
        {note && <p className={`text-[13px] ${hook.status === "active" ? "text-muted" : "text-amber-700"}`}>{note}</p>}
        <ul className="flex flex-wrap gap-1.5" aria-label="Events">
          {hook.event_types.map((e) => (
            <li key={e} className="bg-ficium/8 text-ficium text-[13px] font-mono font-semibold px-2.5 py-0.5 rounded-full border border-ficium/15">{e}</li>
          ))}
        </ul>

        {hook.pending_change && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-[13px] text-amber-800">
            <p className="font-semibold">A change waits for another administrator</p>
            {hook.pending_change.map((r) => (
              <p key={r.field} className="wrap-break-word">{r.field}: {r.before ?? "nothing"} → <strong>{r.after}</strong></p>
            ))}
          </div>
        )}
        {hook.old_secret_until && (
          <p className="text-[13px] text-amber-700">
            Messages are signed with the new and the old secret. The old one ends {formatDistanceToNow(hook.old_secret_until)}.{" "}
            <button onClick={() => endOld.mutate(hook.id)} className="font-semibold underline">End it now</button>
          </p>
        )}
        {hook.not_delivered > 0 && (
          <p className="text-[13px] text-amber-700">
            {events(hook.not_delivered)} could not be delivered.{" "}
            {hook.status === "paused" ? "Resume to send again."
              : <button disabled={resend.isPending} onClick={() => resend.mutate({ id: hook.id })} className="font-semibold underline">Send again</button>}
          </p>
        )}
        {error && <InlineAlert variant="error">{error.message}</InlineAlert>}
        {test.data && !test.isPending && (
          <InlineAlert variant={test.data.delivered ? "success" : "warning"} onDismiss={test.reset}>{testResult(test.data)}</InlineAlert>
        )}

        <div className="flex flex-wrap gap-2">
          {approved && (
            <>
              <Btn variant="secondary" size="sm" icon={Send} loading={test.isPending} onClick={() => test.mutate(hook.id)}>Send test</Btn>
              {!hook.pending_change && <Btn variant="secondary" size="sm" icon={Pencil} onClick={onChange}>Change</Btn>}
              {onNewSecret && <Btn variant="secondary" size="sm" icon={KeyRound} onClick={onNewSecret}>New secret</Btn>}
              <Btn variant="secondary" size="sm" icon={hook.status === "paused" ? Play : Pause} loading={turn.isPending}
                   onClick={() => turn.mutate({ id: hook.id, on: hook.status === "paused" })}>
                {hook.status === "paused" ? "Resume" : "Pause"}
              </Btn>
            </>
          )}
          <Btn variant="ghost" size="sm" icon={Trash2} onClick={() => { remove.reset(); setDeleting(true); }}>
            {hook.status === "pending" ? "Withdraw" : "Delete"}
          </Btn>
        </div>
      </div>

      {approved && (
        <p className="flex flex-wrap items-center justify-between gap-x-4 px-5 py-3 bg-ink/2 border-t border-ink/6 text-[13px] text-muted">
          <Link to={page("events", { endpoint: hook.id })} className="font-semibold text-ficium hover:underline">See its events</Link>
          {hook.last_fired_at && <span>Last sent {formatDistanceToNow(hook.last_fired_at)}</span>}
        </p>
      )}

      <ConfirmModal
        open={deleting} onClose={() => setDeleting(false)} isPending={remove.isPending}
        title={`${hook.status === "pending" ? "Withdraw" : "Delete"} “${hook.label}”?`}
        description={remove.error?.message ?? (hook.status === "pending"
          ? "The approval request is withdrawn too."
          : "Its log goes too, and what is still waiting is never sent. To stop for a while, pause it instead.")}
        confirmLabel={hook.status === "pending" ? "Withdraw" : "Delete endpoint"}
        onConfirm={() => remove.mutate(hook.id, { onSuccess: () => setDeleting(false) })}
      />
    </article>
  );
}

export function WebhooksTab() {
  const { data: hooks = [], isLoading, error } = useWebhooks();
  /** "new", or the endpoint being changed. */
  const [open, setOpen] = useState<"new" | InstitutionWebhook | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [renewing, setRenewing] = useState<InstitutionWebhook | null>(null);

  const addButton = <Btn size="sm" icon={Plus} onClick={() => setOpen("new")}>Add endpoint</Btn>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-[13px] text-muted max-w-[52ch]">
          We call your system when something happens: a new request, an accepted bid, a deal that moved.
        </p>
        {hooks.length > 0 && !secret && addButton}
      </div>

      {secret && (
        <SecretOnce title="Copy this signing secret now. It is not shown again." value={secret} onStored={() => setSecret(null)}>
          Your system checks with it that a message is from Ficium. Messages use the open{" "}
          <a href="https://www.standardwebhooks.com" target="_blank" rel="noreferrer" className="font-semibold underline">Standard Webhooks</a>{" "}
          format, so most languages have a ready library.
        </SecretOnce>
      )}
      {error && <InlineAlert variant="error">{error.message}</InlineAlert>}

      {isLoading ? <SkeletonCard />
        : hooks.length === 0 && !error
          ? <EmptyState icon={Webhook} title="No webhooks yet"
                        description="Add your system's address to be told instead of asking." action={addButton} />
          : hooks.map((w) => <EndpointCard key={w.id} hook={w} onChange={() => setOpen(w)}
                                              onNewSecret={secret ? undefined : () => setRenewing(w)} />)}

      {renewing && <SecretModal hook={renewing} onClose={() => setRenewing(null)} onCreated={setSecret} />}
      {open && <EndpointModal hook={open === "new" ? undefined : open} onClose={() => setOpen(null)} onCreated={setSecret} />}
    </div>
  );
}
