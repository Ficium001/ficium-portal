/** Deals (/deals): every accepted offer, from the first step to booking. Data: usePipelines. */
import { useState } from "react";
import { GitBranch } from "lucide-react";
import { EmptyState, SectionHeader, StatusBadge } from "@/institution/components/primitives";
import { usePipelines } from "@/institution/pipeline/hooks/usePipeline";
import { clockWords, waitingWords } from "@/institution/pipeline/lib/steps";
import type { OpenStage, PipelineSummary } from "@/institution/pipeline/types/pipeline";
import { useMyDepartments } from "@/institution/departments/departments";
import { DealTeam } from "@/institution/departments/DealTeam";
import { ImAway } from "@/institution/sections/components/ImAway";
import { PageFrame } from "@/shared/components/PageFrame";
import { SectionTabs } from "@/shared/components/SectionTabs";
import { locale } from "@/shared/lib/market";
import { formatAmount, formatRate } from "@/shared/lib/format";
import { DataList, Sub, optionsFrom, type Column } from "@/shared/ui/list/DataList";

/** What the bank reads as the deal's state: waiting for a decision, or finished but not booked, say more than "active". */
function state(d: PipelineSummary): { status: string; label: string } {
  if (d.status === "completed") return d.booked ? { status: "completed", label: "Booked" } : d.booked === false ? { status: "pending", label: "To book" } : { status: "completed", label: "Completed" };
  if (d.status !== "active") return { status: d.status, label: d.status };
  return d.current_stage_status === "awaiting_approval" ? { status: "pending", label: "Awaiting approval" } : { status: "open", label: "In progress" };
}
/** The people who have a step of it, or a task on it. */
const people = (d: PipelineSummary) => [...new Set([...d.open_stages.flatMap((s) => (s.owner && s.status === "active" ? [s.owner] : [])), ...(d.tasked ?? [])])];
const forMe = (d: PipelineSummary) => !!d.tasked_me || d.open_stages.some((s) => s.for_me);
/** In a department, and nobody has taken it. */
const free = (s: OpenStage) => s.department !== null && s.owner === null && s.status === "active";
const withClient = (d: PipelineSummary) => d.open_stages.some((s) => s.waiting?.client);
const ME = "@me", NOBODY = "@nobody", CLIENT = "@client";
/** The step that is due first says how the deal is doing. */
const next = (d: PipelineSummary) => d.open_stages.filter((s) => s.due_at).sort((a, b) => a.due_at!.localeCompare(b.due_at!))[0];
const first = (d: PipelineSummary) => next(d)?.due_at ?? (d.status === "active" ? d.current_sla_due_at : null);
const clock = (d: PipelineSummary) => clockWords({ due: first(d), waiting: next(d)?.waiting });

function Due({ d }: { d: PipelineSummary }) {
  const t = clock(d);
  return !t ? <>—</> : <span className={t.late ? "font-semibold text-red-700" : t.soon ? "font-semibold text-amber-800" : ""}>{t.text}</span>;
}

const COLUMNS: Column<PipelineSummary>[] = [
  { key: "deal", label: "Deal", sort: (d) => d.product_label, cell: (d) => <>{d.product_label}<Sub>Client {d.consumer_ref}</Sub></> },
  { key: "amount", label: "Amount", num: true, sort: (d) => Number(d.deal_amount), cell: (d) => <><span className="font-semibold">{formatAmount(d.deal_amount, d.currency ?? undefined)}</span><Sub>{formatRate(d.deal_rate)}, {d.deal_term_months} months</Sub></> },
  { key: "stage", label: "Stage", sort: (d) => d.stages_completed / Math.max(1, d.stages_total), cell: (d) => (
    <>{d.open_stages.length ? d.open_stages.map((s) => s.label).join(", ") : d.current_stage_label || "—"}
      <span aria-hidden className="mt-1 block h-1.5 w-28 rounded-full bg-ink/10"><span className="block h-full rounded-full bg-ficium" style={{ width: `${(100 * d.stages_completed) / Math.max(1, d.stages_total)}%` }} /></span>
      <Sub>{d.stages_completed} of {d.stages_total} done</Sub></>) },
  { key: "with", label: "With", sort: (d) => people(d)[0], cell: (d) => {
    const departments = [...new Set(d.open_stages.flatMap((s) => (s.department ? [s.department] : [])))];
    const waits = [...new Set(d.open_stages.flatMap((s) => { const w = waitingWords(s.waiting); return w ? [w] : []; }))];
    return <>{waits.length > 0 && <span className="block font-semibold text-sky-800">{waits.join(", ")}</span>}{people(d).join(", ") || (d.open_stages.some(free) ? <span className="text-amber-800 font-semibold">Nobody yet</span> : "—")}{departments.length > 0 && <Sub>{departments.join(", ")}</Sub>}</>;
  } },
  { key: "due", label: "Time", sort: first, cell: (d) => <Due d={d} /> },
  { key: "state", label: "Status", sort: (d) => state(d).label, cell: (d) => <StatusBadge {...state(d)} /> },
  { key: "started", label: "Started", sort: (d) => d.started_at, cell: (d) => new Date(d.started_at).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" }) },
];

export function InstitutionPipelines() {
  const { data: deals = [], isLoading } = usePipelines();
  const mine = useMyDepartments();
  const [tab, setTab] = useState<"deals" | "team">("deals");
  const leads = mine.departments.some((d) => d.head);
  const list = (
    <DataList id="deals" label="Deals" items={deals} loading={isLoading} rowKey={(d) => d.id} columns={COLUMNS} href={(d) => `/deals/${d.id}`}
      search={(d) => `${d.product_label} ${d.consumer_ref} ${d.current_stage_label} ${people(d).join(" ")}`} searchHint="Search deals or people"
      filters={[
        { key: "with", label: "With", options: [{ value: ME, label: "Me" }, ...(deals.some(withClient) ? [{ value: CLIENT, label: "The client" }] : []), ...(deals.some((d) => d.open_stages.some(free)) ? [{ value: NOBODY, label: "Nobody yet" }] : []), ...optionsFrom(deals.flatMap(people), (name) => name)],
          test: (d, v) => (v === ME ? forMe(d) : v === CLIENT ? withClient(d) : v === NOBODY ? d.open_stages.some(free) : people(d).includes(v)) },
        ...(mine.on ? [{ key: "department", label: "Department", options: optionsFrom(deals.flatMap((d) => d.open_stages), (s) => s.department), test: (d: PipelineSummary, v: string) => d.open_stages.some((s) => s.department === v) }] : []),
        { key: "stage", label: "Stage", options: optionsFrom(deals.flatMap((d) => d.open_stages), (s) => s.label), test: (d, v) => d.open_stages.some((s) => s.label === v) },
        { key: "state", label: "Status", options: optionsFrom(deals, (d) => state(d).label), test: (d, v) => state(d).label === v },
        { key: "due", label: "Time", options: [{ value: "late", label: "Late" }, { value: "day", label: "Within a day" }],
          test: (d, v) => { const t = clock(d); return !!t && (v === "late" ? t.late : t.soon); } },
      ]}
      empty={<EmptyState icon={GitBranch} title="No deals yet" description="A deal opens here when a client accepts one of your offers." />} />
  );
  return (
    <PageFrame>
      <SectionHeader title="Deals" subtitle="Offers your clients accepted, from the first step to booking." actions={mine.me && !mine.me.away && <ImAway me={mine.me} />} />
      {mine.me?.away && <div className="mb-4"><ImAway me={mine.me} /></div>}
      {!leads ? list : (
        <>
          <SectionTabs idPrefix="deals" label="Deals" active={tab} onChange={setTab} tabs={[{ key: "deals", label: "Deals" }, { key: "team", label: "Departments" }]} />
          <div role="tabpanel" id={`deals-panel-${tab}`} aria-labelledby={`deals-tab-${tab}`} className="mt-5">{tab === "deals" ? list : <DealTeam />}</div>
        </>
      )}
    </PageFrame>
  );
}
