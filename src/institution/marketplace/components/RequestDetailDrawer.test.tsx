import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { MarketplaceRequest } from "@/institution/types/institution";

const get = vi.hoisted(() => vi.fn());
vi.mock("@/shared/lib/portalApi", () => ({ PortalApiError: class extends Error {}, portalApi: { get, post: vi.fn() } }));

import { RequestDetailDrawer } from "./RequestDetailDrawer";

const request = (o: object) => ({
  id: "r1", consumer_ref: "C-12345678", product_type: "home_loan", product_code: "home_loan", product_label: "Home Loan",
  amount: 1500000, currency: "MUR", term_months: 240, status: "bidding", params: {}, metadata: {},
  created_at: "2026-12-22T08:00:00Z", bid_window_closes_at: "2099-01-01T00:00:00Z", ...o,
}) as unknown as MarketplaceRequest;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
beforeEach(() => { document.body.innerHTML = ""; get.mockReset().mockRejectedValue(new Error("404")); });

async function text(o: object): Promise<string> {
  const host = document.body.appendChild(document.createElement("div"));
  await act(async () => {
    createRoot(host).render(
      <QueryClientProvider client={new QueryClient()}>
        <RequestDetailDrawer request={request(o)} onClose={vi.fn()} onBid={vi.fn()} onReject={vi.fn()} isRejecting={false} />
      </QueryClientProvider>);
  });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return host.textContent ?? "";
}

describe("who the client is", () => {
  it("shows the name when it was shared, and never calls that client anonymous", async () => {
    const t = await text({ client_name: "Sam Sample", client_details_shared: true });
    expect(t).toContain("Sam Sample");
    expect(t).not.toMatch(/Anonymised|identity not disclosed/);
  });
  it("shows the items that were shared without a name", async () => {
    get.mockResolvedValue({ request_id: "r1", full_name: null, phone: "+230 5000 0000", disclosed_at: "2026-12-22T08:00:00Z" });
    const t = await text({ client_details_shared: true });
    expect(t).toContain("+230 5000 0000");
    expect(t).not.toMatch(/Anonymised|identity not disclosed/);
  });
  it("stays anonymous without one", async () => {
    expect(await text({ client_name: null })).toMatch(/Anonymised.*identity not disclosed/s);
  });
});
