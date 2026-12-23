/**
 * How soon this bank contacts a client who accepted its offer. The bank's own promise: the
 * client reads it on the acceptance screen and in the alert, or reads no time if none is set.
 * GET / PUT /institution/client-contact. Admins only; a change needs a second person.
 */
import { useId, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Btn, InlineAlert, inputCls } from "@/institution/components/primitives";
import { portalApi, PortalApiError } from "@/shared/lib/portalApi";
import { getTokenPayload } from "@/shared/lib/ficiumAuth";

type Days = number | null;
type ContactTime = { days: Days; pending: { days: Days } | null };

const QK = ["institution", "client-contact"] as const;
const MAX_DAYS = 30;
const words = (d: Days) => (d === null ? "No time promised" : `Within ${d} business day${d === 1 ? "" : "s"}`);

export function ClientContactTime() {
  const qc = useQueryClient();
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);   // null: not editing
  const isAdmin = getTokenPayload()?.user_role === "institution_admin";
  const { data, isError } = useQuery<ContactTime>({
    queryKey: QK, queryFn: () => portalApi.get<ContactTime>("/institution/client-contact"),
  });
  const save = useMutation({
    mutationFn: (days: Days) => portalApi.put<ContactTime>("/institution/client-contact", { days }),
    onSuccess: (next) => { qc.setQueryData(QK, next); setDraft(null); },
  });

  const typed = (draft ?? "").trim();
  const days: Days = typed === "" ? null : Number(typed);
  const valid = days === null || (Number.isInteger(days) && days >= 1 && days <= MAX_DAYS);

  return (
    <section className="bg-white rounded-xl border border-ink/[0.07] px-5 py-4 space-y-3" aria-labelledby={`${id}-title`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id={`${id}-title`} className="font-display font-bold text-[15px] text-ink">Contacting new clients</h2>
          <p className="text-[12px] text-muted mt-0.5">
            What a client is told when they accept your offer. Promise only what your team can keep.
          </p>
        </div>
        {isAdmin && data && !data.pending && draft === null && (
          <Btn variant="secondary" size="sm" onClick={() => { save.reset(); setDraft(data.days?.toString() ?? ""); }}>Change</Btn>
        )}
      </div>

      {isError && <InlineAlert variant="error">Couldn&apos;t load your contact time. Try again shortly.</InlineAlert>}
      {data && draft === null && <p className="text-[13px] font-medium text-ink">{words(data.days)}</p>}
      {data?.pending && (
        <InlineAlert variant="warning">
          Waiting for a second person to approve: {words(data.pending.days).toLowerCase()}. Clients see the current one until then.
        </InlineAlert>
      )}

      {draft !== null && (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (valid && days !== data?.days) save.mutate(days); }}>
          <div>
            <label htmlFor={`${id}-days`} className="block text-[12px] font-semibold text-ink mb-1.5">Business days</label>
            <input id={`${id}-days`} inputMode="numeric" autoComplete="off" value={draft} aria-invalid={!valid}
              aria-describedby={`${id}-hint`} onChange={(e) => setDraft(e.target.value)} className={`${inputCls} max-w-[120px]`} />
            <p id={`${id}-hint`} className={`text-[11px] mt-1 ${valid ? "text-muted" : "text-red-600"}`}>
              A whole number from 1 to {MAX_DAYS}. Leave it empty to promise no time.
            </p>
          </div>
          {save.isError && (
            <InlineAlert variant="error">
              {save.error instanceof PortalApiError ? save.error.message : "Couldn't save. Try again shortly."}
            </InlineAlert>
          )}
          <div className="flex gap-2">
            <Btn type="submit" size="sm" loading={save.isPending} disabled={!valid || days === data?.days}>Save</Btn>
            <Btn variant="ghost" size="sm" onClick={() => setDraft(null)}>Cancel</Btn>
          </div>
        </form>
      )}
    </section>
  );
}
