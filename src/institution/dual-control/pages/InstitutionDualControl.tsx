/**
 * Approvals › Team and setup (/inbox?section=internal) — changes to people, groups, keys, webhooks
 * and settings waiting for a second person. The list itself is ApprovalQueue; what is special here
 * is the follow-up: approving a new person or a password reset sends them their email.
 */
import { useState } from "react";
import { Mail } from "lucide-react";
import { portalApi } from "@/shared/lib/portalApi";
import type { PendingAction } from "@/institution/types/institution";
import { Btn, InlineAlert, Modal } from "@/institution/components/primitives";
import { ApprovalQueue, type ActionMeta } from "@/institution/approvals/components/ApprovalQueue";

const META: ActionMeta = {
  "group.create":               { label: "Group created",          risk: "medium" },
  "group.update":               { label: "Group updated",          risk: "medium" },
  "group.update_modules":       { label: "Group modules updated",  risk: "medium" },
  "group.delete":               { label: "Group deleted",          risk: "high"   },
  "user.create":                { label: "User created",           risk: "medium" },
  "user.update":                { label: "User updated",           risk: "low"    },
  "user.assign_group":          { label: "Group assignment",       risk: "medium" },
  "user.deactivate":            { label: "User deactivated",       risk: "high"   },
  "user.reactivate":            { label: "User reactivated",       risk: "medium" },
  "user.reset_password":        { label: "Password reset",         risk: "high"   },
  "four_eyes.disable":          { label: "Four-eyes switched off", risk: "high"   },
  "user.role_change":           { label: "Role changed",           risk: "high"   },
  "user.remove":                { label: "User removed",           risk: "high"   },
  "user.invite":                { label: "User invited",           risk: "medium" },
  "webhook.create":             { label: "Webhook added",          risk: "high"   },
  "webhook.update":             { label: "Webhook changed",        risk: "high"   },
  "api_key.create":             { label: "API key created",        risk: "high"   },
  "connector.approve":          { label: "Your database connected", risk: "high"  },
  "settings.update":            { label: "Settings updated",       risk: "medium" },
  "institution.modules_update": { label: "Modules updated",        risk: "high"   },
  // Products & benefits
  "workflow.change":            { label: "Deal workflow changed",   risk: "high"   },
  "benefit.create":             { label: "Benefit added",           risk: "low"    },
  "benefit.update":             { label: "Benefit updated",         risk: "low"    },
  "benefit.delete":             { label: "Benefit removed",         risk: "medium" },
  "product.update":             { label: "Product updated",         risk: "medium" },
};

// ─── Outcome of an approved add-user / password reset ─────────────────────────
//   email    the user sets their own password from Keycloak's emailed link.
//            Nobody sees a password, the approver included.
//   error    the approval stands, but the follow-up call failed.

export type Outcome =
  | { kind: "email"; title: string; who: string; emailSent: boolean; message: string }
  | { kind: "error"; title: string; message: string }

type ProvisionReply = {
  created: boolean; email: string; full_name: string | null;
  email_sent?: boolean; message?: string;
}

/** Map a provision-user / release-password reply to what the approver sees. */
function outcomeFrom(r: ProvisionReply, title: string): Outcome {
  const who = r.full_name || r.email
  return {
    kind: "email", title, who, emailSent: r.email_sent === true,
    message: r.message ?? (r.email_sent ? "We emailed them a link (valid 24 hours)." : "The email could not be sent."),
  }
}

function OutcomeModal({ outcome, onClose }: { outcome: Outcome; onClose: () => void }) {
  return (
    <Modal open onClose={onClose} title={outcome.title}>
      <div className="space-y-4">
        {outcome.kind === "error" && <InlineAlert variant="error">{outcome.message}</InlineAlert>}

        {outcome.kind === "email" && (
          <>
            <InlineAlert variant={outcome.emailSent ? "success" : "warning"}>
              <strong>{outcome.who}</strong>: {outcome.message}
            </InlineAlert>
            {outcome.emailSent && (
              <p className="flex items-start gap-2 text-[13px] text-muted">
                <Mail className="w-4 h-4 text-ficium shrink-0 mt-0.5" aria-hidden />
                Nobody sees their password, including you. If the email has not arrived,
                ask them to check spam before requesting another.
              </p>
            )}
          </>
        )}

        <Btn variant="primary" onClick={onClose}>Done</Btn>
      </div>
    </Modal>
  )
}

export default function InstitutionDualControl() {
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  // user.create is provisioned and user.reset_password released once, only to the approver (db/043).
  // Everything else is applied by the database in the same transaction as the approval (db/040):
  // calling the member endpoints here would queue a new request, and loop.
  const followUp = async (action: PendingAction) => {
    const failed = (err: unknown, what: string) => {
      const e = err as { detail?: string; message?: string };
      setOutcome({ kind: "error", title: `${what}: follow-up failed`,
        message: `The approval is recorded, but ${e?.detail ?? e?.message ?? "the server did not respond"}. Try again from Team and groups.` });
    };
    if (action.action_category === "user.create") {
      try {
        const r = await portalApi.post<ProvisionReply>(`/approvals/${action.id}/provision-user`, {});
        if (r.created) setOutcome(outcomeFrom(r, "User added"));
      } catch (err) { failed(err, "User added"); }
    }
    if (action.action_category === "user.reset_password") {
      try {
        const r = await portalApi.post<ProvisionReply>(`/approvals/${action.id}/release-password`, {});
        setOutcome(outcomeFrom({ ...r, created: true }, "Password reset"));
      } catch (err) { failed(err, "Password reset"); }
    }
  };

  return (
    <>
      <ApprovalQueue scope="internal" title="Team and setup" meta={META}
        subtitle="Changes to people, keys, webhooks and settings take effect only after a second person approves them."
        extra={(a) => a.action_category === "connector.approve" && !a.is_mine && a.action_status === "pending" && (
          <p className="text-[13.5px] text-ink">
            Ask whoever runs the connector to read you the fingerprint from its own screen, by phone or in person. Approve only
            if every character is the same: this program will receive your clients' details.
          </p>
        )}
        onApproved={(a) => { void followUp(a); }} />
      {outcome && <OutcomeModal outcome={outcome} onClose={() => setOutcome(null)} />}
    </>
  );
}
