/** Deals (/deals): every accepted offer, from processing to booking. Data: usePipelines. */
import { GitBranch } from "lucide-react";
import { EmptyState, SectionHeader, StatusBadge } from "@/institution/components/primitives";
import { usePipelines } from "@/institution/pipeline/hooks/usePipeline";
import type { PipelineSummary } from "@/institution/pipeline/types/pipeline";
import { PageFrame } from "@/shared/components/PageFrame";
import { locale } from "@/shared/lib/market";
import { formatAmount, formatRate } from "@/shared/lib/format";
import { DataList, Sub, optionsFrom, type Column } from "@/shared/ui/list/DataList";

/** What the bank reads as the deal's state: waiting for a decision, or finished but not booked, say more than "active". */
function state(d: PipelineSummary): { status: string; label: string } {
  if (d.status === "completed") return d.booked ? { status: "completed", label: "Booked" } : d.booked === false ? { status: "pending", label: "To book" } : { status: "completed", label: "Completed" };
  if (d.status !== "active") return { status: d.status, label: d.status };
  return d.current_stage_status === "awaiting_approval" ? { status: "pending", label: "Awaiting approval" } : { status: "open", label: "In progress" };
}
/** The colleagues with something to do on it. */
const tasked = (d: PipelineSummary) => d.tasked ?? [];
const ME = "@me";
const due = (d: PipelineSummary) => (d.status === "active" && d.current_sla_due_at ? new Date(d.current_sla_due_at).getTime() : null);

function Due({ d }: { d: PipelineSummary }) {
  const at = due(d);
  if (at === null) return <>—</>;
  const h = Math.floor((at - Date.now()) / 3_600_000);
  if (d.sla_breached || h < 0) return <span className="font-semibold text-red-700">Overdue</span>;
  return <span className={h < 24 ? "font-semibold text-amber-800" : ""}>{h < 24 ? `${h} h left` : `${Math.floor(h / 24)} days left`}</span>;
}

const COLUMNS: Column<PipelineSummary>[] = [
  { key: "deal", label: "Deal", sort: (d) => d.product_label, cell: (d) => <>{d.product_label}<Sub>Client {d.consumer_ref}</Sub></> },
  { key: "amount", label: "Amount", num: true, sort: (d) => Number(d.deal_amount), cell: (d) => <><span className="font-semibold">{formatAmount(d.deal_amount, d.currency ?? undefined)}</span><Sub>{formatRate(d.deal_rate)}, {d.deal_term_months} months</Sub></> },
  { key: "stage", label: "Stage", sort: (d) => d.stages_completed / Math.max(1, d.stages_total), cell: (d) => <>{d.current_stage_label || "—"}<Sub>{d.stages_completed} of {d.stages_total} done</Sub></> },
  { key: "due", label: "Stage due", sort: due, cell: (d) => <Due d={d} /> },
  { key: "with", label: "With", sort: (d) => tasked(d)[0], cell: (d) => tasked(d).join(", ") || "—" },
  { key: "state", label: "Status", sort: (d) => state(d).label, cell: (d) => <StatusBadge {...state(d)} /> },
  { key: "started", label: "Started", sort: (d) => d.started_at, cell: (d) => new Date(d.started_at).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" }) },
];

export function InstitutionPipelines() {
  const { data: deals = [], isLoading } = usePipelines();
  return (
    <PageFrame>
      <SectionHeader title="Deals" subtitle="Offers your clients accepted, from processing to signature and booking." />
      <DataList id="deals" label="Deals" items={deals} loading={isLoading} rowKey={(d) => d.id} columns={COLUMNS} href={(d) => `/deals/${d.id}`}
        search={(d) => `${d.product_label} ${d.consumer_ref} ${d.current_stage_label} ${tasked(d).join(" ")}`} searchHint="Search deals or people"
        filters={[
          { key: "state", label: "Status", options: optionsFrom(deals, (d) => state(d).label), test: (d, v) => state(d).label === v },
          { key: "stage", label: "Stage", options: optionsFrom(deals.filter((d) => d.status === "active"), (d) => d.current_stage_label), test: (d, v) => d.status === "active" && d.current_stage_label === v },
          { key: "with", label: "With", options: [{ value: ME, label: "Me" }, ...optionsFrom(deals.flatMap(tasked), (name) => name)], test: (d, v) => (v === ME ? !!d.tasked_me : tasked(d).includes(v)) },
          { key: "due", label: "Due", options: [{ value: "late", label: "Overdue" }, { value: "day", label: "Within a day" }],
            test: (d, v) => { const at = due(d); if (at === null) return false; const late = d.sla_breached || at < Date.now(); return v === "late" ? late : !late && at < Date.now() + 86_400_000; } },
        ]}
        empty={<EmptyState icon={GitBranch} title="No deals yet" description="A deal opens here when a client accepts one of your offers." />} />
    </PageFrame>
  );
}
