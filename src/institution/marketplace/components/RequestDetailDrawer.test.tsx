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

describe("two people ask together", () => {
  const metadata = { kyc_verified: true, gross_monthly_income: 85000, income_basis: "told", dsr_post_pct: 61.9, dsr_example_rate: 0.09,
    co_applicants: [{ role: "co_applicant", profile: { kyc_verified: true, age: 34, gross_monthly_income: 65000, income_basis: "payslip_provided", existing_monthly_repayment: 0 } }],
    joint: { gross_monthly_income: 150000, dsr_post_pct: 35.1 } };
  it("shows each person's figures, the total, and which of them the rules read", async () => {
    const t = await text({ metadata, joint_facts: { joint: true, gross_monthly_income: 150000 } });
    expect(t).toContain("2 people ask together");
    expect(t).toMatch(/First personPerson 2Together/);
    expect(t).toMatch(/Pay before deductions\S* 85,000 a month\S* 65,000 a month\S* 150,000 a month/);
    expect(t).toMatch(/With this loan62% of pay35% of pay/);
    expect(t).toContain("Payslip provided, not checked");
    expect(t).toContain("Your rules read the figures together.");
    expect(t).toContain("What we know about the first person");
  });
  it("says so when the bank counts the first person only, and nothing for one person", async () => {
    expect(await text({ metadata, joint_facts: { joint: true } })).toContain("Your rules read the first person's figures.");
    document.body.innerHTML = "";
    expect(await text({ metadata: { gross_monthly_income: 85000 } })).not.toMatch(/ask together|first person/);
  });
});

describe("what we know, and who says so", () => {
  const metadata = { kyc_verified: true, employment_status: "employed", years_employed: 3, gross_monthly_income: 45000, income_basis: "payslip_provided",
    income_verified: false, existing_monthly_repayment: 5000, dsr_current_pct: 11.1, dsr_post_pct: 32.3, dsr_example_rate: 0.09 };
  it("never calls an income checked that nobody checked", async () => {
    const t = await text({ metadata });
    expect(t).toContain("IdentityConfirmedChecked by Ficium");
    expect(t).toMatch(/Pay before deductions\S* 45,000 a monthTold by the client/);
    expect(t).toContain("PayslipProvidedNot checked by Ficium");
    expect(t).toContain("With this loanAbout 32% of payWorked out by Ficium, at 9%");
  });
  it("says what a client is paid in, and whether the exchange rate can move the repayments", async () => {
    const euro = { ...metadata, gross_monthly_income: 200000, income_currency: "EUR", income_amount: 4000 };
    const inRupees = await text({ currency: "MUR", metadata: euro });
    expect(inRupees).toMatch(/Pay before deductionsEUR 4,000 a month, about \S* 200,000/);
    expect(inRupees).toContain("Paid in EUR, asks for MUR. Repayments move with the rate.");
    expect(await text({ currency: "EUR", home_rate: 50, metadata: euro })).toContain("None on repayments: paid in EUR too");
    expect(await text({ currency: "MUR", metadata: { ...metadata, income_currency: "MUR" } })).not.toContain("Exchange rate risk");
  });
  it("leaves out a share that ignored interest, and an income that is not there", async () => {
    const t = await text({ metadata: { kyc_verified: true, dsr_post_pct: 20 } });
    expect(t).toContain("Identity");
    expect(t).not.toMatch(/With this loan|Pay before|Payslip/);
  });
});

describe("what a saver asked for", () => {
  const deposit = { product_code: "deposit", product_type: "deposit", product_label: "Deposit", term_months: 36, metadata: { investment_product_answers: {
    interest_payment: "Yearly", term_preference: "36 months", withdrawal: "No", early_note: "<img src=x onerror=alert(1)>" } } };
  it("shows when interest is paid and the length, on the screen", async () => {
    const t = await text(deposit);
    expect(t).toContain("Interest paidYearly");
    expect(t).toContain("Length asked for36 months");
  });
  it("prints a client's words as words, never as code", async () => {
    const pages: string[] = [];
    vi.stubGlobal("Blob", class { constructor(parts: string[]) { pages.push(parts.join("")); } });
    vi.stubGlobal("URL", { createObjectURL: () => "blob:x", revokeObjectURL: () => undefined });
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    await text(deposit);
    for (const b of document.querySelectorAll("button")) if (/pdf|print|download/i.test(`${b.textContent} ${b.title} ${b.getAttribute("aria-label")}`)) await act(async () => { b.click(); });
    expect(pages).toHaveLength(1);
    expect(pages[0]).toContain("Yearly");
    expect(pages[0]).not.toContain("<img src=x");
    open.mockRestore(); vi.unstubAllGlobals();
  });
});
