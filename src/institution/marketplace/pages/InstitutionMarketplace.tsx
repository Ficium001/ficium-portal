/**
 * @page InstitutionMarketplace
 * @route /marketplace
 * @access protected — admin, analyst
 * @requires module: marketplace
 * @description
 *   Live marketplace feed. Shows all open client requests visible to
 *   this institution. Analysts can open a request detail drawer and
 *   submit a bid (which enters maker-checker). All bids require a
 *   second admin to approve in /approvals before final submission.
 *
 *   Two tabs: the requests as a list (search, filters, sorting), and what the
 *   market is pricing. A row opens the request; "Price an offer" goes to pricing.
 *
 * @dataSource
 *   useMarketplace    → marketplace_requests / requests (30 s auto-refetch)
 *   useProducts       → products table (1 hr cache)
 *   useIntelligence   → intelligence view (5 min cache)
 *
 * @owner Ficium Engineering
 * @lastReviewed 2025-08
 */

import { PageFrame } from '@/shared/components/PageFrame'
import { useLive } from "@/institution/hooks/useLive";
import { NotLiveNotice } from "@/shared/components/NotLiveBanner";
import { useState, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import {
  useMarketplace, useProducts, useRejectRequest, useMyInstitution,
} from "@/institution/hooks/useInstitution";
import { shownTier } from "@/institution/client-tiers/lib/tiers";
import { ImAway } from "@/institution/sections/components/ImAway";
import { MyTeam } from "@/institution/sections/components/MyTeam";
import { sectionColumns, sectionFilters } from "@/institution/sections/components/listParts";
import { useMySections } from "@/institution/sections/hooks";
import { useIntelligence } from "@/shared/lib/intelligence";
import { RequestDetailDrawer }  from "@/institution/marketplace/components/RequestDetailDrawer";
import type { MarketplaceRequest } from "@/institution/types/institution";
import { SectionHeader, InlineAlert, Btn, EmptyState } from "@/institution/components/primitives";
import { SectionTabs } from "@/shared/components/SectionTabs";
import { DataList, Sub, optionsFrom, type Column } from "@/shared/ui/list/DataList";
import { formatAmount, formatProductType } from "@/shared/lib/format";
import { useUrlTab } from "@/shared/lib/useUrlTab";

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────


const nameOf = (r: MarketplaceRequest) => r.product_label ?? r.product_type.replace(/_/g, " ");
const msLeft = (r: MarketplaceRequest) => (r.status === "closed" ? 0 : new Date(r.bid_window_closes_at).getTime() - Date.now());

function Closes({ r }: { r: MarketplaceRequest }) {
  const ms = msLeft(r);
  if (ms <= 0) return <span className="text-muted">Closed</span>;
  const h = Math.floor(ms / 3_600_000), m = Math.floor((ms % 3_600_000) / 60_000);
  const text = h >= 48 ? `${Math.floor(h / 24)} days` : h > 0 ? `${h} h ${m} min` : `${m} min`;
  return <span className={ms < 2 * 3_600_000 ? "font-semibold text-red-700" : ""}>{text}</span>;
}

const COLUMNS: Column<MarketplaceRequest>[] = [
  { key: "product", label: "Request", sort: nameOf, cell: (r) => <>{nameOf(r)}<Sub>{r.client_name ?? `Client ${(r.consumer_ref ?? r.client_ref)?.slice(0, 8) ?? ""}`}{r.metadata?.co_applicants?.length ? ", joint request" : ""}</Sub></> },
  { key: "amount", label: "Amount", num: true, sort: (r) => Number(r.amount), cell: (r) => <span className="font-semibold">{formatAmount(Number(r.amount), r.currency)}</span> },
  { key: "term", label: "Term", num: true, sort: (r) => r.term_months, cell: (r) => (r.term_months ? `${r.term_months} months` : "—") },
  { key: "tier", label: "Client tier", sort: shownTier, cell: (r) => (shownTier(r) ? <>{shownTier(r)}{r.client_tier?.source !== "bank" && r.ficium_score ? <span className="text-muted">, {r.ficium_score}</span> : null}</> : "—") },
  { key: "bids", label: "Bids so far", num: true, sort: (r) => r.bid_count ?? 0, cell: (r) => r.bid_count ?? 0 },
  { key: "closes", label: "Closes in", sort: (r) => (msLeft(r) > 0 ? msLeft(r) : null), cell: (r) => <Closes r={r} /> },
];
/** A bank with its own copy of the API sees its own offers only, so there is nothing to count. */
const COLUMNS_OWN_COPY = COLUMNS.filter((c) => c.key !== "bids");

// ─────────────────────────────────────────────────────────────────────────────
// Market intelligence strip
// ─────────────────────────────────────────────────────────────────────────────

type Rate = NonNullable<ReturnType<typeof useIntelligence>["intel"]>["marketRates"][number];

function MarketRates() {
  const { intel, loading } = useIntelligence();
  const won = (r: Rate) => intel?.acceptanceIntel.find((a) => a.product_type === r.product_type)?.avg_winning_rate_pct;
  const busy = (r: Rate) => intel?.competitiveness.find((c) => c.product_type === r.product_type)?.avg_bids_per_request;
  return (
    <>
      <p className="text-[14px] text-muted mb-4 max-w-[72ch]">What banks on Ficium are offering, all together and never by name. Updated every five minutes.</p>
      <DataList id="market-rates" label="Market rates" loading={loading} items={intel?.marketRates ?? []} rowKey={(r) => r.product_type}
        search={(r) => formatProductType(r.product_type)} searchHint="Search products"
        columns={[
          { key: "product", label: "Product", sort: (r) => formatProductType(r.product_type), cell: (r) => formatProductType(r.product_type) },
          { key: "avg", label: "Average rate", num: true, sort: (r) => Number(r.avg_rate_pct), cell: (r) => <span className="font-semibold">{r.avg_rate_pct}%</span> },
          { key: "range", label: "Range", num: true, cell: (r) => `${r.min_rate_pct}% to ${r.max_rate_pct}%` },
          { key: "won", label: "Winning average", num: true, sort: won, cell: (r) => (won(r) == null ? "—" : `${won(r)}%`) },
          { key: "bids", label: "Bids per request", num: true, sort: busy, cell: (r) => busy(r) ?? "—" },
        ]}
        empty={<EmptyState title="No market rates yet" description="They appear once enough banks have bid on a product to show an average without naming anyone." />} />
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Page — thin orchestrator
// ─────────────────────────────────────────────────────────────────────────────

export default function InstitutionMarketplace() {
  const { data: institution }                       = useMyInstitution();
  const { live }                                    = useLive();
  const { data: requests = [], isLoading, refetch } = useMarketplace(undefined, { enabled: live === true });
  const { data: products  = [] }                    = useProducts();
  const rejectRequest                                = useRejectRequest();

  const mine = useMySections();
  const leads = mine.on && mine.sections.some((s) => s.head);
  const [tab, setTab] = useUrlTab(["open", "team", "rates"] as const);
  // The open request is in the address: a notification can lead straight to it.
  const [params, setParams] = useSearchParams();
  const asked = params.get("request");
  const detailRequest = requests.find((r) => r.id === asked) ?? null;
  const setDetailRequest = useCallback((r: MarketplaceRequest | null) => setParams((now) => {
    const next = new URLSearchParams(now);
    if (r) next.set("request", r.id); else next.delete("request");
    return next;
  }, { replace: true }), [setParams]);
  const navigate = useNavigate();
  const [declineSuccessId, setDeclineSuccessId] = useState<string | null>(null);

  const modules  = institution?.modules ?? [];
  const canBid   = modules.includes("marketplace");

  const open = requests.filter((r) => msLeft(r) > 0).length;
  const columns = requests.some((r) => r.bid_count === null) ? COLUMNS_OWN_COPY : COLUMNS;

  const handleReject = useCallback(async (reason: string) => {
    if (!detailRequest) return;
    try {
      await rejectRequest.mutateAsync({ requestId: detailRequest.id, reason: reason || undefined });
      setDeclineSuccessId(detailRequest.id);
      setDetailRequest(null);
    } catch {
      /* error surfaced via rejectRequest.error in the drawer */
    }
  }, [detailRequest, rejectRequest, setDetailRequest]);

  if (live === false) return <PageFrame><SectionHeader title="Requests" /><NotLiveNotice /></PageFrame>;

  return (
    <PageFrame>
      <SectionHeader title="Requests" subtitle="What clients are asking for now. New ones appear by themselves."
        actions={<>{mine.on && !mine.me?.away && <ImAway me={mine.me} />}<Btn variant="secondary" size="sm" icon={RefreshCw} onClick={() => refetch()}>Refresh</Btn></>} />
      {mine.on && mine.me?.away && <div className="mb-4"><ImAway me={mine.me} /></div>}
      <SectionTabs idPrefix="requests" label="Requests" active={tab} onChange={setTab}
        tabs={[{ key: "open", label: "Requests", badge: open || undefined }, ...(leads ? [{ key: "team" as const, label: "My team" }] : []), { key: "rates", label: "Market rates" }]} />
      <div role="tabpanel" id={`requests-panel-${tab}`} aria-labelledby={`requests-tab-${tab}`} className="mt-5">
        {asked && !detailRequest && !isLoading && tab === "open" && (
          <div className="mb-4"><InlineAlert variant="info" onDismiss={() => setDetailRequest(null)}>That request isn’t in your list any more. It closed, or a colleague has it now.</InlineAlert></div>
        )}
        {tab === "rates" ? <MarketRates /> : tab === "team" && leads ? <MyTeam /> : (
          <DataList id="requests" label="Requests" loading={isLoading} items={requests} rowKey={(r) => r.id} columns={[...columns.slice(0, 1), ...sectionColumns(requests), ...columns.slice(1)]}
            search={(r) => `${nameOf(r)} ${r.client_name ?? ""} ${r.consumer_ref ?? r.client_ref ?? ""}`} searchHint="Search product or client"
            initialSort={{ key: "closes", dir: "asc" }} quiet={(r) => msLeft(r) <= 0} onOpen={setDetailRequest}
            filters={[
              ...sectionFilters(requests),
              { key: "product", label: "Product", options: optionsFrom(requests, (r) => r.product_type, (v) => products.find((p) => p.code === v)?.label ?? formatProductType(v)), test: (r, v) => r.product_type === v },
              { key: "tier", label: "Tier", options: optionsFrom(requests, (r) => r.ficium_risk_tier), test: (r, v) => r.ficium_risk_tier === v },
              { key: "state", label: "Bidding", options: [{ value: "open", label: "Open" }, { value: "soon", label: "Closes today" }, { value: "closed", label: "Closed" }],
                test: (r, v) => (v === "closed" ? msLeft(r) <= 0 : msLeft(r) > 0 && (v === "open" || msLeft(r) < 86_400_000)) },
            ]}
            rowActions={(r) => canBid && msLeft(r) > 0 && r.section?.can_offer !== false ? <Btn size="sm" variant="secondary" onClick={() => navigate(`/bids/new/${r.id}`)}>Price an offer</Btn> : null}
            empty={<EmptyState title="No open requests right now" description="New requests in your products appear here as clients post them." />} />
        )}
      </div>

      {declineSuccessId && (
        <div className="mt-4">
          <InlineAlert variant="success" onDismiss={() => setDeclineSuccessId(null)}>
            Request declined — the client has been notified.
          </InlineAlert>
        </div>
      )}

      {detailRequest && (
        <RequestDetailDrawer
          request={detailRequest}
          onClose={() => setDetailRequest(null)}
          onBid={() => navigate(`/bids/new/${detailRequest.id}`)}
          onReject={handleReject}
          isRejecting={rejectRequest.isPending}
          rejectError={rejectRequest.error?.message}
        />
      )}
    </PageFrame>
  );
}
