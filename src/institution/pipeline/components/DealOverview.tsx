/**
 * DealOverview — the deal page's first tab: where it stands, tasks, terms, borrower, processing stages.
 */
import type { PipelineDetail } from "@/institution/pipeline/types/pipeline";
import { DealSummaryPanel }      from "./DealSummaryPanel";
import { BorrowerIdentityPanel } from "./BorrowerIdentityPanel";
import { StageCard }             from "./StageCard";
import { CreditDecisionHistory } from "./CreditDecisionHistory";
import { DealStanding }          from "./DealStanding";
import { isOpen }                from "../lib/steps";
import { DealTasks }             from "@/institution/tasks/components/DealTasks";

export function DealOverview({ deal }: { deal: PipelineDetail }) {
  // The page's own notice already says when and why it was closed.
  const closed = deal.status === "declined" || deal.status === "withdrawn";

  return (
    <div className="space-y-5">
      {!closed && <DealStanding deal={deal} />}
      <DealTasks pipelineId={deal.id} closed={closed} />
      <DealSummaryPanel amount={deal.deal_amount} currency={deal.currency} rate={deal.deal_rate} termMonths={deal.deal_term_months} />
      <BorrowerIdentityPanel
        title={deal.co_applicants?.length ? "Client, first person" : "Client"}
        name={deal.borrower_name}
        email={deal.borrower_email}
        phone={deal.borrower_phone}
        address={deal.borrower_address}
      />
      {deal.co_applicants?.map((p, i) => (
        <BorrowerIdentityPanel key={i} title={p.role === "guarantor" ? "Guarantor" : `Client, person ${i + 2}`}
          name={p.full_name} email={p.email ?? null} phone={p.phone ?? null} address={p.address ?? null} />
      ))}
      <div>
        <h2 className="text-[13px] font-semibold text-ink mb-3">Processing stages</h2>
        <div className="space-y-2">
          {deal.stages.map((stage) => (
            <StageCard key={`${stage.id}-${stage.status}`} stage={stage} deal={deal} isActive={isOpen(stage)} />
          ))}
        </div>
      </div>
      <CreditDecisionHistory decisions={deal.credit_decisions ?? []} />
    </div>
  );
}
