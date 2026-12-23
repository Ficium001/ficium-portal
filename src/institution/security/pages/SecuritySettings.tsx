/**
 * Setup › Security — the bank's own sign-in rules (ADR 0009): password rules, lockout,
 * second factor and timeouts, applied to the bank's own Keycloak realm.
 * Ficium sets a floor the bank can only tighten (the API and the database both check it).
 * Every change needs a second person; that control can't be switched off.
 * GET / PUT /institution/security.
 */
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import {
  Btn, FormField, InlineAlert, SectionHeader, SkeletonCard, inputCls,
} from "@/institution/components/primitives";
import { PageFrame } from "@/shared/components/PageFrame";
import { portalApi, PortalApiError } from "@/shared/lib/portalApi";
import { getTokenPayload } from "@/shared/lib/ficiumAuth";

export interface Policy {
  password_min_length:    number
  require_upper:          boolean
  require_lower:          boolean
  require_digit:          boolean
  require_special:        boolean
  password_history:       number
  password_expiry_days:   number
  lockout_after_failures: number
  second_factor:          "otp" | "passkey" | "either"
  idle_timeout_minutes:   number
  max_session_hours:      number
}
type NumberKey = { [K in keyof Policy]: Policy[K] extends number ? K : never }[keyof Policy]

interface SecurityState {
  own_sign_in:     boolean
  sign_in_address: string | null
  policy:          Policy
  summary:         string[]
  floor:           Policy
  limits:          Record<NumberKey, { min: number; max: number }>
  pending:         { id: string; policy: Policy; created_at: string; mine: boolean } | null
}

const QK = ["institution", "security"] as const

const NUMBERS: { key: NumberKey; label: string; hint: string }[] = [
  { key: "password_min_length",    label: "Minimum password length",   hint: "Characters." },
  { key: "password_history",       label: "Passwords remembered",      hint: "Can't be reused." },
  { key: "password_expiry_days",   label: "Change password every (days)", hint: "0 = never." },
  { key: "lockout_after_failures", label: "Lock after failed attempts", hint: "Locked for a while, longer each time." },
  { key: "idle_timeout_minutes",   label: "Sign out after idle (minutes)", hint: "Warned a minute before." },
  { key: "max_session_hours",      label: "Longest session (hours)",   hint: "Then sign in again." },
];
const CHARS: { key: keyof Policy; label: string }[] = [
  { key: "require_upper", label: "An upper-case letter" },
  { key: "require_lower", label: "A lower-case letter" },
  { key: "require_digit", label: "A digit" },
  { key: "require_special", label: "A special character" },
];
const FACTORS: { key: Policy["second_factor"]; label: string; hint: string }[] = [
  { key: "otp",     label: "Authenticator app", hint: "A 6-digit code from an app on the phone." },
  { key: "passkey", label: "Passkey",           hint: "Fingerprint, face or security key. Phishing-resistant." },
  { key: "either",  label: "Either",            hint: "Each person may use whichever they set up." },
];

/** Problems with a draft, for the form (the API and database check the same). */
export function draftProblems(p: Policy, limits: SecurityState["limits"]): string[] {
  const out: string[] = [];
  for (const n of NUMBERS) {
    const v = p[n.key]; const { min, max } = limits[n.key];
    if (!Number.isInteger(v) || v < min || v > max) out.push(`${n.label}: from ${min} to ${max}.`);
  }
  if (p.max_session_hours * 60 < p.idle_timeout_minutes) {
    out.push("The longest session can't be shorter than the idle sign-out.");
  }
  return out;
}

export default function SecuritySettings() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery<SecurityState>({
    queryKey: QK, queryFn: () => portalApi.get<SecurityState>("/institution/security"),
  });
  const [draft, setDraft] = useState<Policy | null>(null);
  const [sent, setSent] = useState(false);
  useEffect(() => { if (data && !draft) setDraft(data.policy); }, [data, draft]);
  const isAdmin = getTokenPayload()?.user_role === "institution_admin";

  const save = useMutation({
    mutationFn: (p: Policy) => portalApi.put("/institution/security", p),
    onSuccess: async () => { setSent(true); await qc.invalidateQueries({ queryKey: QK }); },
  });

  const header = <SectionHeader title="Sign-in security" subtitle="How your staff sign in to the portal. A change needs a second person." />;
  if (isLoading || !draft) return (
    <PageFrame narrow>{header}{error
      ? <InlineAlert variant="error">Couldn&apos;t load your security settings. Try again shortly.</InlineAlert>
      : <SkeletonCard />}</PageFrame>
  );
  if (!data) return null;

  const set = <K extends keyof Policy>(k: K, v: Policy[K]) => { setSent(false); setDraft({ ...draft, [k]: v }); };
  const problems = draftProblems(draft, data.limits);
  const changed = JSON.stringify(draft) !== JSON.stringify(data.policy);

  return (
    <PageFrame narrow>
      {header}
      <div className="space-y-6">

      {!data.own_sign_in ? (
        <InlineAlert variant="info">
          Your bank still signs in through Ficium&apos;s shared sign-in, which uses Ficium&apos;s
          standard rules. Once Ficium moves your bank to its own sign-in address, you can set
          your own rules here.
        </InlineAlert>
      ) : (
        <>
          <div className="rounded-xl border border-line bg-white p-4 flex gap-3">
            <ShieldCheck className="w-5 h-5 text-ficium shrink-0 mt-0.5" aria-hidden />
            <div className="text-[13px]">
              <p className="font-semibold text-ink">In force now</p>
              <ul className="mt-1 text-muted list-disc pl-4 space-y-0.5">
                {data.summary.map((l) => <li key={l}>{l}</li>)}
              </ul>
              {data.sign_in_address && (
                <p className="mt-2 text-muted">Your staff sign in at{" "}
                  <span className="font-mono text-ink">{data.sign_in_address}</span></p>
              )}
            </div>
          </div>

          {data.pending && (
            <InlineAlert variant="warning">
              A change is waiting for a second person to approve it in Approvals
              {data.pending.mine ? " (you asked for it, so someone else must approve)" : ""}.
            </InlineAlert>
          )}

          <fieldset disabled={!isAdmin || save.isPending} className="space-y-5">
            <div>
              <p className="text-[13px] font-semibold text-ink mb-2">Second factor (always required)</p>
              <div className="grid sm:grid-cols-3 gap-2" role="radiogroup" aria-label="Second factor">
                {FACTORS.map((f) => (
                  <label key={f.key} className={`border rounded-lg p-3 cursor-pointer text-[12.5px] ${
                    draft.second_factor === f.key ? "border-ficium bg-ficium/5" : "border-ink/10 bg-white"}`}>
                    <input type="radio" name="second_factor" className="sr-only" checked={draft.second_factor === f.key}
                           onChange={() => set("second_factor", f.key)} />
                    <span className="font-semibold text-ink block">{f.label}</span>
                    <span className="text-muted">{f.hint}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {NUMBERS.map((n) => (
                <FormField key={n.key} label={n.label}
                           hint={`${n.hint} ${data.limits[n.key].min}–${data.limits[n.key].max}.`}>
                  <input type="number" className={inputCls} aria-label={n.label}
                         min={data.limits[n.key].min} max={data.limits[n.key].max} step={1}
                         value={Number.isNaN(draft[n.key]) ? "" : draft[n.key]}
                         onChange={(e) => set(n.key, e.target.value === "" ? NaN : Number(e.target.value))} />
                </FormField>
              ))}
            </div>

            <div>
              <p className="text-[13px] font-semibold text-ink mb-2">Passwords must also contain</p>
              <div className="flex flex-wrap gap-4 text-[13px]">
                {CHARS.map((c) => (
                  <label key={c.key} className="flex items-center gap-2">
                    <input type="checkbox" checked={Boolean(draft[c.key])}
                           onChange={(e) => set(c.key, e.target.checked as Policy[typeof c.key])} />
                    {c.label}
                  </label>
                ))}
              </div>
            </div>
          </fieldset>

          {problems.length > 0 && (
            <InlineAlert variant="error">{problems.join(" ")}</InlineAlert>
          )}
          {save.error && (
            <InlineAlert variant="error">
              {save.error instanceof PortalApiError ? save.error.message : "That didn't work. Try again."}
            </InlineAlert>
          )}
          {sent && (
            <InlineAlert variant="success">
              Sent for approval. A second person must approve it in Approvals; until then the
              current rules apply. New rules apply at each person&apos;s next sign-in or password change.
            </InlineAlert>
          )}

          {isAdmin ? (
            <div className="flex gap-2">
              <Btn variant="primary" onClick={() => save.mutate(draft)} loading={save.isPending}
                   disabled={!changed || problems.length > 0 || !!data.pending}>
                Ask for approval
              </Btn>
              {changed && <Btn variant="ghost" onClick={() => { setDraft(data.policy); setSent(false); }}>Undo changes</Btn>}
            </div>
          ) : (
            <p className="text-[13px] text-muted">Only your bank&apos;s administrators can change these.</p>
          )}
          <p className="text-[13px] text-muted">
            Ficium&apos;s minimum: at least {data.floor.password_min_length} characters,
            the last {data.floor.password_history} passwords not reused, a second factor always,
            sign-out after at most 30 minutes idle and 10 hours in all.
          </p>
        </>
      )}
      </div>
    </PageFrame>
  );
}
