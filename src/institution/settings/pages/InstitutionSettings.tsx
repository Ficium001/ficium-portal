/**
 * @page InstitutionSettings
 * @route /setup?section=institution, and &tab=<key> for its other pages (alerts link to webhooks)
 *   Each part is a page of its own in the Setup menu (settings/manifest.tsx).
 * @access protected — inst:settings; API keys and webhooks for administrators only
 * @description
 *   The bank itself: profile (read-only), compliance documents, plan. And Developers, for its
 *   administrators: how the API is doing, every call and event, keys and webhooks.
 *   New keys, new endpoints and changes to one are approved by a second administrator (Inbox).
 *
 * @dataSource
 *   useMyInstitution   → institutions table (5 min cache)
 *   useMyRole          → institution_members (10 min cache)
  *   useProducts         → products table (1 hr cache)
 *
 * @owner Ficium Engineering
 * @lastReviewed 2025-08
 */

import { openSignedDocument } from '@/shared/lib/openDocument'
import { useState, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Clock, Upload, CheckCircle2, XCircle, AlertCircle, ExternalLink, KeyRound, ShieldCheck, ShieldAlert,
  } from "lucide-react";
import {
  useMyInstitution, useMyRole,
  useDocuments, useDocTypes, useCompliance, useRegisterDocument,
} from "@/institution/hooks/useInstitution";
import { useMyGroup } from '@/shared/hooks/useMyGroup';
import type { Institution, DocType, InstitutionDoc } from "@/institution/types/institution";
import { portalApi } from "@/shared/lib/portalApi";
import {
  SectionHeader, StatusBadge, InlineAlert, EmptyState,
  Btn,
} from "@/institution/components/primitives";
import { ClientContactTime }    from "@/institution/settings/components/ClientContactTime";
import { ApiKeysTab }           from "@/institution/settings/components/ApiKeysTab";
import { WebhooksTab }          from "@/institution/settings/components/WebhooksTab";
import { PlanUsageTab }         from "@/institution/settings/components/PlanUsageTab";
import { Overview }             from "@/institution/settings/developers/Overview";
import { TestRequests } from "@/institution/settings/developers/TestRequests";
import { ApiCalls }             from "@/institution/settings/developers/ApiCalls";
import { Events }               from "@/institution/settings/developers/Events";
import { OnPremise }            from "@/institution/settings/on-premise/OnPremise";
import { PageFrame } from "@/shared/components/PageFrame"

// ─────────────────────────────────────────────────────────────────────────────
// Tab types
// ─────────────────────────────────────────────────────────────────────────────

type Part = "profile" | "documents" | "plan" | keyof typeof DEVELOPERS;
const DEVELOPERS = {
  "developers": Overview, "api-calls": ApiCalls, "events": Events, "api-keys": ApiKeysTab, "webhooks": WebhooksTab,
  "test-requests": TestRequests, "on-premise": OnPremise,
};
const PARTS: Record<Part, { title: string; subtitle: string }> = {
  "profile":   { title: "Bank profile", subtitle: "Your bank as Ficium has it. To change a detail, contact your Ficium account manager." },
  "documents": { title: "Compliance documents", subtitle: "Ficium must approve every required document before your bank can bid." },
  "plan":      { title: "Plan and usage", subtitle: "The modules in your plan and how much you used them in the last 30 days." },
  "developers": { title: "API overview", subtitle: "How your systems' calls to Ficium are doing, and what to do about those that fail." },
  "api-calls": { title: "API calls", subtitle: "Every call your systems made with an API key, kept for 90 days." },
  "events":    { title: "Events", subtitle: "Everything we told your systems and what they answered, kept for 90 days." },
  "api-keys":  { title: "API keys", subtitle: "Let your own systems read requests, place bids and update deals." },
  "webhooks":  { title: "Webhooks", subtitle: "Be told in your own system when something happens here." },
  "test-requests": { title: "Test requests", subtitle: "Try your set-up from the request to the booking, without a client." },
  "on-premise": { title: "On-premise", subtitle: "Your clients' details and documents are kept in your own database. Ficium's connector runs beside it and brings them here when your staff open them." },
};

// ─────────────────────────────────────────────────────────────────────────────
// ProfileTab
// ─────────────────────────────────────────────────────────────────────────────

const WHERE_KEPT: Record<Institution["deployment_model"], string> = {
  saas: "Kept by Ficium", paas: "In your own cloud", on_prem: "In your own database (on-premise)",
};

function ProfileTab({ institution }: { institution: Institution }) {
  const fields: [string, string][] = [
    ["Institution name",  institution.name],
    ["Legal name",        institution.legal_name],
    ["Type",              institution.institution_type.replace(/_/g, " ")],
    ["Client data",       WHERE_KEPT[institution.deployment_model]],
    ["Country",           institution.country],
    ["Regulator",         institution.regulator
                            ? (institution.regulator_name ? `${institution.regulator_name} (${institution.regulator})` : institution.regulator)
                            : "—"],
    ["Reg number",        institution.reg_number ?? "—"],
    ["Contact email",     institution.primary_contact_email ?? "—"],
    ["Contact phone",     institution.primary_contact_phone ?? "—"],
  ];

  return (
    <div className="space-y-5">
      <ClientContactTime />
      <div className="border-y border-line">
        <div className="divide-y divide-ink/5">
          {fields.map(([label, value]) => (
            <div key={label} className="flex items-center py-3.5">
              <div className="w-44 text-[13.5px] text-muted shrink-0">{label}</div>
              <div className="text-[13px] font-medium text-ink">{label === "Contact email" ? value : value.charAt(0).toUpperCase() + value.slice(1)}</div>
            </div>
          ))}
          {/* Compliance status */}
          <div className="flex items-center py-3.5">
            <div className="w-44 text-[13.5px] text-muted shrink-0">Compliance status</div>
            <StatusBadge status={institution.compliance_status} size="xs" />
          </div>
          {/* How this bank bids: set by Ficium, never by the bank */}
          <div className="flex items-start py-3.5">
            <div className="w-44 text-[13.5px] text-muted shrink-0">Your bids</div>
            <div className="text-[13px] text-ink">
              <div className="font-medium">{institution.bid_disclosure === "anonymous" ? "Anonymous" : "With your name"}</div>
              <div className="text-[13px] text-muted mt-0.5">
                {institution.bid_disclosure === "anonymous"
                  ? "Borrowers see \"Anonymous institution\" until they accept your offer, and you see anonymous borrowers."
                  : "Borrowers see your name. Ficium decides whether banks can bid anonymously."}
              </div>
            </div>
          </div>
          {/* Onboarding stage */}
          <div className="flex items-center py-3.5">
            <div className="w-44 text-[13.5px] text-muted shrink-0">Onboarding stage</div>
            <StatusBadge status={institution.onboarding_stage} size="xs"
              label={institution.onboarding_stage.replace(/_/g, " ")} />
          </div>
        </div>
        {/* Licensed modules */}
        <div className="py-4 border-t border-line">
          <div className="text-[13.5px] text-muted mb-2.5">Licensed modules</div>
          <div className="flex gap-2 flex-wrap">
            {institution.modules.map((m) => (
              <span
                key={m}
                className="bg-ficium/8 text-ficium border border-ficium/20 text-[13px] font-semibold px-3 py-1 rounded-full"
              >
                {m}
              </span>
            ))}
            {institution.modules.length === 0 && (
              <span className="text-[13px] text-muted italic">No modules assigned yet</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// DocumentsTab — compliance document upload and status
// ─────────────────────────────────────────────────────────────────────────────

const DOC_STATUS_CFG = {
  approved:     { label: "Approved",       Icon: CheckCircle2, cls: "text-emerald-600" },
  pending:      { label: "Pending review", Icon: Clock,        cls: "text-amber-500"   },
  rejected:     { label: "Rejected",       Icon: XCircle,      cls: "text-red-500"     },
  expired:      { label: "Expired",        Icon: AlertCircle,  cls: "text-red-500"     },
  not_uploaded: { label: "Not uploaded",   Icon: AlertCircle,  cls: "text-ink/30"      },
} as const;

function ComplianceBanner() {
  const { data } = useCompliance();
  if (!data) return null;
  if (data.can_bid) {
    return (
      <div className="flex items-center gap-3 p-4 bg-emerald-50 border border-emerald-200 rounded-xl mb-6">
        <ShieldCheck size={18} className="text-emerald-600 shrink-0" />
        <div>
          <p className="text-[13px] font-bold text-emerald-800">Compliance verified</p>
          <p className="text-[13px] text-emerald-700">All required documents approved. Your institution can submit bids.</p>
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-3 p-4 bg-amber-50 border border-amber-200 rounded-xl mb-6">
      <ShieldAlert size={18} className="text-amber-600 shrink-0 mt-0.5" />
      <div>
        <p className="text-[13px] font-bold text-amber-800">Compliance incomplete</p>
        <p className="text-[13px] text-amber-700 mt-0.5">
          {data.missing_docs.length > 0
            ? `Missing: ${data.missing_docs.join(", ")}.`
            : "Some documents are pending review or require re-upload."}{" "}
          Bid submission is locked until all mandatory documents are approved by Ficium.
        </p>
      </div>
    </div>
  );
}

function DocRow({
  docType, doc, onUpload, uploading,
}: {
  docType: DocType; doc: InstitutionDoc | undefined;
  onUpload: (id: string, file: File) => Promise<void>; uploading: string | null;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const status = (doc?.status ?? "not_uploaded") as keyof typeof DOC_STATUS_CFG;
  const { label, Icon, cls } = DOC_STATUS_CFG[status];

  return (
    <div className="flex items-start gap-4 px-5 py-4 border-b border-ink/5 last:border-0">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[13px] font-semibold text-ink">{docType.label}</span>
          {docType.is_mandatory
            ? <span className="text-[13px] font-bold text-red-500">REQUIRED</span>
            : <span className="text-[13px] text-muted">Optional</span>}
        </div>
        {docType.description && <p className="text-[13px] text-muted mt-0.5">{docType.description}</p>}
        <div className="flex items-center gap-1.5 mt-1.5">
          <Icon size={12} className={cls} />
          <span className="text-[13px] text-muted">{label}</span>
          {doc?.uploaded_at && (
            <span className="text-[13px] text-muted">· {new Date(doc.uploaded_at).toLocaleDateString()}</span>
          )}
        </div>
        {doc?.rejection_reason && (
          <p className="text-[13px] text-red-600 bg-red-50 px-2 py-1 rounded-lg mt-1">{doc.rejection_reason}</p>
        )}
        {doc && (
          <div className="flex items-center gap-1.5 mt-1">
            <span className="text-[13px] text-muted truncate max-w-[200px]">{doc.file_name}</span>
            <a
              href="#"
              onClick={(e) => { e.preventDefault(); void openSignedDocument(`/documents/${doc.id}/download`); }}
              className="text-ficium hover:text-ficium/70"
            >
              <ExternalLink size={11} />
            </a>
          </div>
        )}
      </div>
      <div className="shrink-0">
        <input ref={ref} type="file" className="hidden" accept=".pdf,.jpg,.jpeg,.png"
          onChange={async e => {
            const file = e.target.files?.[0];
            if (file) await onUpload(docType.id, file);
            e.target.value = "";
          }}
        />
        <Btn
          variant={doc?.status === "approved" ? "ghost" : "secondary"}
          size="sm"
          loading={uploading === docType.id}
          onClick={() => ref.current?.click()}
        >
          <Upload size={12} />
          {doc ? "Re-upload" : "Upload"}
        </Btn>
      </div>
    </div>
  );
}

function DocumentsTab() {
  const { data: docTypes = [], isLoading: typesLoading } = useDocTypes();
  const { data: docs = [],     isLoading: docsLoading  } = useDocuments();
  const registerDoc = useRegisterDocument();
  const [uploading, setUploading] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const docMap = Object.fromEntries(docs.map(d => [d.doc_type_id, d]));
  const mandatory = docTypes.filter(dt => dt.is_mandatory);
  const optional  = docTypes.filter(dt => !dt.is_mandatory);
  const isLoading = typesLoading || docsLoading;

  const handleUpload = async (docTypeId: string, file: File) => {
    setUploadError(null);
    setUploading(docTypeId);
    try {
      const { upload_url, storage_path } = await portalApi.post<{
        upload_url: string; storage_path: string;
      }>("/documents/upload-url", { doc_type_id: docTypeId, file_name: file.name, mime_type: file.type });

      await fetch(upload_url, { method: "PUT", body: file, headers: { "Content-Type": file.type } });

      await registerDoc.mutateAsync({
        doc_type_id: docTypeId, storage_path, file_name: file.name, mime_type: file.type,
      });
    } catch (e: unknown) {
      setUploadError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setUploading(null);
    }
  };

  return (
    <div>
      <ComplianceBanner />
      {uploadError && (
        <div className="mb-4">
          <InlineAlert variant="error" onDismiss={() => setUploadError(null)}>{uploadError}</InlineAlert>
        </div>
      )}
      {isLoading ? (
        <div className="space-y-2 animate-pulse">
          {[1,2,3].map(i => <div key={i} className="h-16 bg-ink/4 rounded-xl" />)}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-line overflow-hidden">
            <div className="px-5 py-3.5 border-b border-line bg-ink/1">
              <h3 className="text-[13px] font-bold text-ink">Required documents</h3>
              <p className="text-[13px] text-muted mt-0.5">All must be approved by Ficium before your institution can bid.</p>
            </div>
            {mandatory.map(dt => (
              <DocRow key={dt.id} docType={dt} doc={docMap[dt.id]} onUpload={handleUpload} uploading={uploading} />
            ))}
          </div>
          {optional.length > 0 && (
            <div className="bg-white rounded-xl border border-line overflow-hidden">
              <div className="px-5 py-3.5 border-b border-line bg-ink/1">
                <h3 className="text-[13px] font-bold text-ink">Optional documents</h3>
                <p className="text-[13px] text-muted mt-0.5">Not required for bidding but may be requested during onboarding.</p>
              </div>
              {optional.map(dt => (
                <DocRow key={dt.id} docType={dt} doc={docMap[dt.id]} onUpload={handleUpload} uploading={uploading} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

export default function InstitutionSettings() {
  const [params] = useSearchParams();
  const asked = params.get("tab");
  const tab: Part = asked && asked in PARTS ? asked as Part : "profile";
  const { data: institution }    = useMyInstitution();
  const { data: role }           = useMyRole();
  const { data: myGroup }        = useMyGroup();

  // Resolve admin from the group already working in the shell (useMyRole
  // may return undefined if institution_members query fails)
  const isAdmin =
    role?.role === "admin" || !!role?.is_primary_admin ||
    !!(myGroup?.label?.toLowerCase().includes("admin"));

  const Developers = tab in DEVELOPERS ? DEVELOPERS[tab as keyof typeof DEVELOPERS] : null;
  return (
    <PageFrame>
      <SectionHeader {...PARTS[tab]} />
      {tab === "profile"   && institution && <ProfileTab institution={institution} />}
      {tab === "documents" && <DocumentsTab />}
      {tab === "plan"      && <PlanUsageTab />}
      {Developers && (isAdmin ? <Developers />
        : <EmptyState icon={KeyRound} title="For administrators" description="Only your bank's administrators can see and manage what connects your systems to Ficium." />)}
    </PageFrame>
  );
}
