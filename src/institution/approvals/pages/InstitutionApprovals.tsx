/**
 * Approvals › Offers to clients (/inbox?section=bids) — new offers, better terms and withdrawals
 * waiting for a second person. The list itself is ApprovalQueue.
 */
import { currency } from "@/shared/lib/market";
import type { PendingAction } from "@/institution/types/institution";
import { ApprovalQueue, type ActionMeta } from "../components/ApprovalQueue";

const META: ActionMeta = {
  "bid.submit":   { label: "New offer",    risk: "medium" },
  "bid.improve":  { label: "Better terms", risk: "medium" },
  "bid.withdraw": { label: "Withdrawal",   risk: "medium" },
};

/** What the bank knows about the client. No contact details. */
function ClientDossier({ action }: { action: PendingAction }) {
  if (!action.action_category.startsWith("bid.")) return null;

  const p       = action.payload as Record<string, unknown>;
  const dossier = p.client_dossier as Record<string, unknown> | undefined;
  const client  = p.client        as Record<string, unknown> | undefined;

  if (!dossier && !client) return null;

  const fmtMoney = (v: unknown) =>
    typeof v === "number" && v > 0
      ? v >= 1_000_000 ? `${currency()} ${(v / 1_000_000).toFixed(1)}M` : `${currency()} ${Number(v).toLocaleString()}`
      : "—";

  const rows = [
    { label: "Monthly income",   value: fmtMoney(dossier?.monthly_income)                          },
    { label: "Net worth",        value: fmtMoney(dossier?.total_net_worth)                          },
    { label: "Employment",       value: dossier?.employment_status ? String(dossier.employment_status).replace(/_/g, " ") : "—" },
    { label: "Health score",     value: typeof dossier?.health_score     === "number" ? `${dossier.health_score}/100` : "—" },
    { label: "Risk score",       value: typeof dossier?.risk_score       === "number" ? `${dossier.risk_score}/100`   : "—" },
    { label: "Affordability",    value: typeof dossier?.affordability_score === "number" ? `${dossier.affordability_score}/100` : "—" },
    { label: "Existing loans",   value: dossier?.has_existing_loans ? "Yes" : dossier?.has_existing_loans === false ? "No" : "—" },
    { label: "Country",          value: client?.country  ? String(client.country)  : "—" },
    { label: "KYC status",       value: client?.kyc_status ? String(client.kyc_status).replace(/_/g, " ") : "—" },
  ].filter((r) => r.value !== "—");

  if (!rows.length) return null;

  return (
    <section aria-label="About the client">
      <h3 className="text-[14px] font-semibold text-ink mb-2">About the client <span className="font-normal text-muted">Contact details are not disclosed.</span></h3>
      <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-8 gap-y-3 text-[13.5px]">
        {rows.map((r) => <div key={r.label}><dt className="text-muted">{r.label}</dt><dd className="font-semibold text-ink first-letter:uppercase">{r.value}</dd></div>)}
      </dl>
    </section>
  );
}

export default function InstitutionApprovals() {
  return (
    <ApprovalQueue scope="bids" title="Offers to clients" meta={META}
      subtitle="Offers reach a client only after a second person approves them. Every decision is kept in the audit log."
      extra={(a) => <ClientDossier action={a} />} />
  );
}
