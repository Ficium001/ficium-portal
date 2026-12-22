/** The Messages page: who is waiting, and the way into each conversation. */
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const get = vi.fn();
vi.mock("@/shared/lib/portalApi", () => ({
  PortalApiError: class extends Error {}, portalApi: { get: (p: string) => get(p), post: vi.fn() },
}));

import InstitutionMessages from "./InstitutionMessages";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ago = (h: number) => new Date(Date.now() - h * 3_600_000 - 1000).toISOString();
const thread = (o: object) => ({
  request_id: "r1", client_ref: "C-12345678", client_name: null, product_label: "Home Loan", amount: "1500000.00", currency: "MUR",
  last_message_at: ago(1), last_side: "borrower", last_body: "Is insurance required?", waiting_since: null,
  is_open: true, is_winner: false, closed_reason: null, ...o,
});
const CLOSED = { messages: [], is_open: false, is_winner: false, closed_reason: "no_offer", can_send: false, can_send_free_text: false, knows_client: false, currency: "MUR" };

async function show(path: string, threads: object[]) {
  get.mockImplementation((p: string) => Promise.resolve(p === "/marketplace/messages" ? threads : p.includes("templates") ? [] : CLOSED));
  const host = document.body.appendChild(document.createElement("div"));
  await act(async () => {
    createRoot(host).render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/messages" element={<InstitutionMessages />} />
            <Route path="/messages/:requestId" element={<InstitutionMessages />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>);
  });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return host;
}

beforeEach(() => { document.body.innerHTML = ""; });

describe("Messages", () => {
  it("says who is waiting and for how long, and names a client only when the bank knows them", async () => {
    const host = await show("/messages", [
      thread({ waiting_since: ago(3) }),
      thread({ request_id: "r2", client_name: "Asha Patel", last_side: "institution", last_body: "The offered rate is final." }),
      thread({ request_id: "r3", is_open: false, closed_reason: "offer_ended" }),
    ]);
    expect(host.textContent).toContain("1 client is waiting for an answer");
    const row = (id: string) => host.querySelector(`a[href="/messages/${id}"]`)?.textContent;
    expect(row("r1")).toContain("Client C-123456");
    expect(row("r1")).toContain("Waiting 3h");
    expect(row("r1")).toContain("Home Loan, MUR 1,500,000");
    expect(row("r2")).toContain("Asha Patel");
    expect(row("r2")).toContain("Your bank: The offered rate is final.");
    expect(row("r3")).toContain("Closed");
  });

  it("opens a conversation that is not in the list yet", async () => {
    const host = await show("/messages/r9", []);
    expect(get).toHaveBeenCalledWith("/marketplace/requests/r9/messages");
    expect(host.querySelector("h2")?.textContent).toBe("Client");
    expect(host.textContent).toContain("once your offer is live");
  });

  it("explains an empty page", async () => {
    expect((await show("/messages", [])).textContent).toContain("No messages yet");
  });
});
