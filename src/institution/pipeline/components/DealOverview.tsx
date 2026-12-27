/**
 * DealOverview — the deal page's first tab: where it stands, tasks, terms, borrower, processing stages.
 */
import type { PipelineDetail } from "@/institution/pipeline/types/pipeline";
import { DealSummaryPanel }      from "./DealSummaryPanel";
import { BorrowerIdentityPanel } from "./BorrowerIdentityPanel";
import { StageCard }             from "./StageCard";
import { CreditDecisionHistory } from "./CreditDecisionHistory";
import { DealStanding }          from "./DealStanding";
import { DealTasks }             from "@/institution/tasks/components/DealTasks";

export function DealOverview({ deal }: { deal: PipelineDetail }) {
  const activeStageId = deal.stages.find(
    (s) => s.status === "active" || s.status === "awaiting_approval",
  )?.id;
  // The page's own notice already says when and why it was closed.
  const closed = deal.status === "declined" || deal.status === "withdrawn";

  return (
    <div className="space-y-5">
      {!closed && <DealStanding deal={deal} />}
      <DealTasks pipelineId={deal.id} closed={closed} />
      <DealSummaryPanel amount={deal.deal_amount} currency={deal.currency} rate={deal.deal_rate} termMonths={deal.deal_term_months} />
      <BorrowerIdentityPanel
        name={deal.borrower_name}
        email={deal.borrower_email}
        phone={deal.borrower_phone}
        address={deal.borrower_address}
      />
      <div>
        <h2 className="text-[13px] font-semibold text-ink mb-3">Processing stages</h2>
        <div className="space-y-2">
          {deal.stages.map((stage) => (
            <StageCard key={stage.id} stage={stage} pipelineId={deal.id} isActive={stage.id === activeStageId} />
          ))}
        </div>
      </div>
      <CreditDecisionHistory decisions={deal.credit_decisions ?? []} />
    </div>
  );
}
