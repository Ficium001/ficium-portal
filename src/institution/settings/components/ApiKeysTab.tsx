/**
 * API keys (Setup › Institution): how the bank's own systems sign in to Ficium.
 *
 * One administrator creates a key and sees it once; a second one approves it in the Inbox.
 * Any administrator can revoke one, at once. Keys are never deleted: bookings and credit
 * decisions name the key that recorded them.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Key, Plus } from "lucide-react";
import {
  useApiKeys, useApiKeyScopes, useCreateApiKey, useReplaceApiKey, useRevokeApiKey,
} from "@/institution/hooks/useInstitution";
import type { ApiKey, ApiKeyScope } from "@/institution/types/institution";
import { formatDistanceToNow } from "@/institution/lib/utils";
import { API_URL } from "@/shared/lib/portalApi";
import { locale } from "@/shared/lib/market";
import {
  Btn, ConfirmModal, EmptyState, FormField, InlineAlert, Modal, SkeletonCard, StatusBadge, inputCls,
} from "@/institution/components/primitives";
import { SecretOnce } from "./SecretOnce";

const STATUS: Record<ApiKey["status"], { badge: string; label: string }> = {
  pending:  { badge: "pending",  label: "Waiting for approval" },
  active:   { badge: "active",   label: "Active" },
  expired:  { badge: "expired",  label: "Ended" },
  revoked:  { badge: "inactive", label: "Revoked" },
  rejected: { badge: "rejected", label: "Rejected" },
};
const LIFETIMES = [{ days: 365, label: "1 year" }, { days: 182, label: "6 months" }, { days: 91, label: "3 months" }];
const DAY_MS = 86_400_000;

const day = (iso: string) =>
  new Date(iso).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" });
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const daysLeft = (iso: string) => Math.ceil((new Date(iso).getTime() - Date.now()) / DAY_MS);

function KeyCard({ apiKey, scopes, onRevoke, onReplace }: {
  apiKey: ApiKey; scopes: ApiKeyScope[]; onRevoke?: () => void; onReplace?: () => void;
}) {
  const { badge, label } = STATUS[apiKey.status];
  const left = daysLeft(apiKey.expires_at);
  const facts = [
    apiKey.requested_by && `Created by ${apiKey.requested_by}, ${day(apiKey.created_at)}`,
    apiKey.approved_by && `Approved by ${apiKey.approved_by}`,
    apiKey.revoked_at && `Revoked by ${apiKey.revoked_by ?? "an administrator"}, ${day(apiKey.revoked_at)}`,
    apiKey.status !== "revoked" && apiKey.status !== "rejected" && `${apiKey.status === "expired" ? "Ended" : "Ends"} ${day(apiKey.expires_at)}`,
    apiKey.last_used_at
      ? `Last used ${formatDistanceToNow(apiKey.last_used_at)}${apiKey.last_used_ip ? ` from ${apiKey.last_used_ip}` : ""}`
      : apiKey.status === "active" && "Never used",
  ].filter(Boolean);

  return (
    <article aria-label={apiKey.label} className="bg-white rounded-xl border border-line p-5 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display font-bold text-[14px] text-ink wrap-break-word">{apiKey.label}</h3>
          <code className="text-[13px] font-mono text-muted">{apiKey.key_prefix}…</code>
        </div>
        <StatusBadge status={badge} label={label} size="xs" />
      </div>
      <ul className="flex flex-wrap gap-1.5" aria-label="What it can do">
        {apiKey.scopes.map((s) => (
          <li key={s} title={s} className="bg-ficium/8 text-ficium text-[13px] font-semibold px-2.5 py-0.5 rounded-full border border-ficium/15">
            {scopes.find((x) => x.key === s)?.label ?? s}
          </li>
        ))}
      </ul>
      <p className="text-[13px] text-muted">{facts.join(" · ")}</p>
      {apiKey.status === "pending" && (
        <p className="text-[13px] text-amber-700">Another administrator approves it in Approvals. Until then it does not work.</p>
      )}
      {apiKey.rejection_note && <p className="text-[13px] text-red-600">Not approved: {apiKey.rejection_note}</p>}
      {apiKey.status === "pending" && apiKey.replaces && (
        <p className="text-[13px] text-muted">
          Takes over from {apiKey.replaces}…, which works for {plural(apiKey.overlap_days ?? 0, "day")} more once this one is approved.
        </p>
      )}
      {apiKey.status === "active" && (apiKey.replaced_by || left <= 30) && (
        <p className="text-[13px] text-amber-700">
          Stops in {plural(left, "day")}.{" "}
          {apiKey.replaced_by ? `Switch your system to ${apiKey.replaced_by}… before then.` : "Replace it now: both keys work while you switch over."}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {onReplace && apiKey.status === "active" && !apiKey.replaced_by && (
          <Btn variant="secondary" size="sm" onClick={onReplace}>Replace</Btn>
        )}
        {onRevoke && (
          <Btn variant="secondary" size="sm" onClick={onRevoke}>{apiKey.status === "pending" ? "Withdraw" : "Revoke"}</Btn>
        )}
        {apiKey.last_used_at && (
          <Link to={`/setup?section=institution&tab=api-calls&key=${apiKey.id}`} className="text-[13px] font-semibold text-ficium hover:underline px-2">
            See its calls
          </Link>
        )}
      </div>
    </article>
  );
}

function CreateKeyModal({ scopes, onClose, onCreated }: {
  scopes: ApiKeyScope[]; onClose: () => void; onCreated: (rawKey: string) => void;
}) {
  const [label, setLabel] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [days, setDays] = useState(LIFETIMES[0]!.days);
  const create = useCreateApiKey();
  const ready = label.trim() !== "" && picked.length > 0;

  const submit = () =>
    create.mutate({ label: label.trim(), scopes: picked, expires_days: days },
      { onSuccess: (key) => { onCreated(key.raw_key); onClose(); } });

  return (
    <Modal open onClose={onClose} title="Create an API key">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (ready) submit(); }}>
        {create.error && <InlineAlert variant="error">{create.error.message}</InlineAlert>}
        <FormField label="Which system will use it?" hint="One key per system, so you can stop one without the others.">
          <input aria-label="Which system will use it?" value={label} onChange={(e) => setLabel(e.target.value)}
                 placeholder="Loan origination system" maxLength={120} className={inputCls} />
        </FormField>
        <fieldset>
          <legend className="text-[13px] font-semibold text-ink mb-1.5">What may it do?</legend>
          <div className="space-y-1.5">
            {scopes.map((s) => (
              <label key={s.key} className="flex items-start gap-3 px-3.5 py-2.5 rounded-xl border border-ink/10 cursor-pointer hover:border-ficium/30 has-checked:border-ficium/40 has-checked:bg-ficium/4">
                <input type="checkbox" className="mt-0.5 accent-ficium" checked={picked.includes(s.key)}
                       onChange={() => setPicked((p) => p.includes(s.key) ? p.filter((x) => x !== s.key) : [...p, s.key])} />
                <span className="text-[13px]">
                  <span className="font-semibold text-ink">{s.label}</span>{" "}
                  <code className="text-[13px] font-mono text-muted">{s.key}</code>
                  <span className="block text-muted">{s.description}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <FormField label="How long should it work?">
          <select aria-label="How long should it work?" value={days} onChange={(e) => setDays(Number(e.target.value))} className={inputCls}>
            {LIFETIMES.map((l) => <option key={l.days} value={l.days}>{l.label}</option>)}
          </select>
        </FormField>
        <p className="text-[13px] text-muted">
          You will see the key once, right after this. It works when another administrator has approved it in Approvals.
        </p>
        <div className="flex gap-3">
          <Btn type="submit" disabled={!ready} loading={create.isPending}>Create key</Btn>
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
        </div>
      </form>
    </Modal>
  );
}

const OVERLAPS = [{ days: 7, label: "7 days" }, { days: 1, label: "1 day" }, { days: 30, label: "30 days" }];

function ReplaceKeyModal({ apiKey, onClose, onCreated }: {
  apiKey: ApiKey; onClose: () => void; onCreated: (rawKey: string) => void;
}) {
  const [days, setDays] = useState(LIFETIMES[0]!.days);
  const [overlap, setOverlap] = useState(OVERLAPS[0]!.days);
  const replace = useReplaceApiKey();
  const submit = () => replace.mutate({ id: apiKey.id, expires_days: days, overlap_days: overlap },
    { onSuccess: (key) => { onCreated(key.raw_key); onClose(); } });
  return (
    <Modal open onClose={onClose} title={`Replace “${apiKey.label}”`}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        {replace.error && <InlineAlert variant="error">{replace.error.message}</InlineAlert>}
        <p className="text-[13px] text-muted">
          You get a new key that may do the same. Another administrator approves it in Approvals; from then both keys work,
          so your system can switch over without a gap.
        </p>
        <FormField label="How long should the old key keep working?" hint="Counted from the approval. If the old key leaked, revoke it instead.">
          <select aria-label="How long should the old key keep working?" value={overlap} onChange={(e) => setOverlap(Number(e.target.value))} className={inputCls}>
            {OVERLAPS.map((o) => <option key={o.days} value={o.days}>{o.label}</option>)}
          </select>
        </FormField>
        <FormField label="How long should the new key work?">
          <select aria-label="How long should the new key work?" value={days} onChange={(e) => setDays(Number(e.target.value))} className={inputCls}>
            {LIFETIMES.map((l) => <option key={l.days} value={l.days}>{l.label}</option>)}
          </select>
        </FormField>
        <div className="flex gap-3">
          <Btn type="submit" loading={replace.isPending}>Create the new key</Btn>
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
        </div>
      </form>
    </Modal>
  );
}

export function ApiKeysTab({ isAdmin }: { isAdmin: boolean }) {
  const { data: keys = [], isLoading, error } = useApiKeys(isAdmin);
  const { data: scopes = [] } = useApiKeyScopes(isAdmin);
  const revoke = useRevokeApiKey();
  const [creating, setCreating] = useState(false);
  const [rawKey, setRawKey] = useState<string | null>(null);
  const [replacing, setReplacing] = useState<ApiKey | null>(null);
  const [ending, setEnding] = useState<ApiKey | null>(null);

  if (!isAdmin) {
    return <EmptyState icon={Key} title="For administrators"
                       description="Only your bank's administrators can see and manage API keys." />;
  }
  const inUse = keys.filter((k) => k.status === "pending" || k.status === "active");
  const over = keys.filter((k) => !inUse.includes(k));
  const createButton = <Btn size="sm" icon={Plus} onClick={() => setCreating(true)}>Create key</Btn>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-[13px] text-muted max-w-[52ch]">
          <a href={`${API_URL}/v1/docs`} target="_blank" rel="noreferrer"
             className="inline-flex items-center gap-1 font-semibold text-ficium hover:underline">
            API reference <ExternalLink className="w-3 h-3" aria-hidden />
          </a>
        </p>
        {inUse.length > 0 && !rawKey && createButton}
      </div>

      {rawKey && (
        <SecretOnce title="Copy this key now. It is not shown again." value={rawKey} onStored={() => setRawKey(null)}>
          Put it in your vault. It works when another administrator has approved it in Approvals.
        </SecretOnce>
      )}
      {error && <InlineAlert variant="error">{error.message}</InlineAlert>}

      {isLoading ? <SkeletonCard />
        : inUse.length === 0 && !error
          ? <EmptyState icon={Key} title="No API keys yet"
                        description="Create one to connect your loan system or core banking." action={createButton} />
          : inUse.map((k) => <KeyCard key={k.id} apiKey={k} scopes={scopes}
              onRevoke={() => { revoke.reset(); setEnding(k); }} onReplace={rawKey ? undefined : () => setReplacing(k)} />)}

      {over.length > 0 && (
        <details>
          <summary className="text-[13px] text-muted cursor-pointer select-none">
            {over.length} {over.length === 1 ? "key" : "keys"} no longer in use
          </summary>
          <div className="mt-3 space-y-3">{over.map((k) => <KeyCard key={k.id} apiKey={k} scopes={scopes} />)}</div>
        </details>
      )}

      {creating && <CreateKeyModal scopes={scopes} onClose={() => setCreating(false)} onCreated={setRawKey} />}
      {replacing && <ReplaceKeyModal apiKey={replacing} onClose={() => setReplacing(null)} onCreated={setRawKey} />}
      <ConfirmModal
        open={ending !== null} onClose={() => setEnding(null)} isPending={revoke.isPending}
        title={ending?.status === "pending" ? "Withdraw this key?" : `Revoke “${ending?.label}”?`}
        description={revoke.error?.message ?? (ending?.status === "pending"
          ? "The approval request is withdrawn too. The key can never be used."
          : "Whatever uses this key is refused from its next call. This cannot be undone.")}
        confirmLabel={ending?.status === "pending" ? "Withdraw" : "Revoke key"}
        onConfirm={() => ending && revoke.mutate(ending.id, { onSuccess: () => setEnding(null) })}
      />
    </div>
  );
}
