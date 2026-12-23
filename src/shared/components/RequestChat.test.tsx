/** The bank's conversation with a client: what can be typed, what is sent, and who may write. */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const get = vi.fn();
const post = vi.fn();
vi.mock("@/shared/lib/portalApi", () => {
  class PortalApiError extends Error {
    status: number;
    constructor(status: number, message: string) { super(message); this.status = status; }
  }
  return { PortalApiError, portalApi: { get: (p: string) => get(p), post: (p: string, b: unknown) => post(p, b) } };
});

import { PortalApiError } from "@/shared/lib/portalApi";
import RequestChat from "./RequestChat";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TEMPLATES = [
  { code: "a.docs_list", label: "List required documents", body_template: "We will need the following: {documents}.",
    params_schema: { documents: { type: "string_list", max_items: 12, max_len: 60 } }, sort_order: 1 },
  { code: "a.fees_breakdown", label: "Break down the fees", body_template: "Fee breakdown: {fees}.",
    params_schema: { fees: { type: "label_amount_list", max_items: 12 } }, sort_order: 2 },
  { code: "a.conditions_note", label: "Clarify a condition", body_template: "Clarification on conditions: {note}.",
    params_schema: { note: { type: "enum", values: ["salary_domiciliation"],
      labels: { salary_domiciliation: "your salary must be paid into an account with us" } } }, sort_order: 3 },
];
const OPEN = { messages: [], is_open: true, is_winner: false, closed_reason: null, can_send: true, can_send_free_text: false, knows_client: false, currency: "MUR" };
const CLIENT_MSG = { id: "m1", request_id: "r1", sender_type: "client", sender_label: "Client", body: "Is insurance required?", kind: "structured",
  template_code: "q.insurance", params: {}, created_at: "2026-12-22T10:00:00Z" };

let host: HTMLElement;
let root: Root;
let qc: QueryClient;
let threads: Record<string, object>;

beforeEach(() => {
  post.mockReset().mockResolvedValue({ id: "m9" });
  get.mockReset().mockImplementation((path: string) =>
    Promise.resolve(path.includes("message-templates") ? TEMPLATES : threads[path.split("/")[3] ?? ""]));
  threads = { r1: OPEN };
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; });

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });
async function show(requestId = "r1") {
  await act(async () => { root.render(<QueryClientProvider client={qc}><RequestChat requestId={requestId} /></QueryClientProvider>); });
  await settle();
}
function set(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype
    : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
  return act(async () => { el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true })); });
}
/** One key at a time, reading the box back after each, as a person types. */
async function type(el: () => HTMLInputElement, text: string) {
  for (const ch of text) await set(el(), el().value + ch);
}
const q = <T extends Element>(sel: string) => host.querySelector(sel) as T;
const button = (label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === label)!;
const click = async (el: HTMLElement) => { await act(async () => { el.click(); }); await settle(); };

describe("answering with a set message", () => {
  it("keeps spaces and commas in a list, one line per entry", async () => {
    await show();
    await set(q<HTMLSelectElement>("select"), "a.docs_list");
    await type(() => q("input[aria-label='Documents 1']"), "Proof of address, recent");
    expect(q<HTMLInputElement>("input[aria-label='Documents 1']").value).toBe("Proof of address, recent");
    await click(button("Add another"));
    expect(document.activeElement).toBe(q("input[aria-label='Documents 2']"));
    await type(() => q("input[aria-label='Documents 2']"), "NIC");
    expect(host.textContent).toContain("We will need the following: Proof of address, recent, NIC.");
    await click(button("Send"));
    expect(post).toHaveBeenCalledWith("/marketplace/requests/r1/messages",
      { kind: "structured", template_code: "a.docs_list", params: { documents: ["Proof of address, recent", "NIC"] } });
    expect(q<HTMLSelectElement>("select").value).toBe("");
  });

  it("gives fee examples in the request's currency, and does not send an empty list", async () => {
    threads.r1 = { ...OPEN, currency: "EUR" };
    await show();
    await set(q<HTMLSelectElement>("select"), "a.fees_breakdown");
    const box = q<HTMLInputElement>("input[aria-label='Fees 1']");
    expect(box.placeholder).toBe("e.g. Arrangement fee EUR 5,000");
    await set(box, "   ");
    expect(button("Send").disabled).toBe(true);
  });

  it("shows a condition as the client will read it, not its code", async () => {
    await show();
    await set(q<HTMLSelectElement>("select"), "a.conditions_note");
    expect(host.textContent).toContain("Clarification on conditions: ….");
    await set(q<HTMLSelectElement>("fieldset select, label select"), "salary_domiciliation");
    expect(host.textContent).toContain("Clarification on conditions: your salary must be paid into an account with us.");
    expect(host.textContent).not.toContain("salary_domiciliation");
  });

  it("asks for the messages that fit this request", async () => {
    await show();
    expect(get).toHaveBeenCalledWith("/marketplace/requests/message-templates?request_id=r1");
  });
});

describe("who may write", () => {
  it.each([
    ["no_offer", "once your offer is live"],
    ["offer_ended", "no longer live"],
    ["other_accepted", "another bank's offer"],
  ])("closed because %s", async (closed_reason, text) => {
    threads.r1 = { ...OPEN, is_open: false, can_send: false, closed_reason };
    await show();
    expect(host.textContent).toContain(text);
    expect(host.querySelector("select, textarea, form")).toBeNull();
  });

  it("a role that only reads sees the messages and no form", async () => {
    threads.r1 = { ...OPEN, can_send: false, messages: [CLIENT_MSG] };
    await show();
    expect(host.textContent).toContain("Is insurance required?");
    expect(host.textContent).toContain("not send them");
    expect(host.querySelector("form")).toBeNull();
  });

  it.each([[false, true], [true, false]])("says the client is unknown only when that is true (knows: %s)", async (knows_client, said) => {
    threads.r1 = { ...OPEN, knows_client };
    await show();
    expect(host.textContent?.includes("don't see who the client is")).toBe(said);
  });
});

describe("after the client accepts", () => {
  beforeEach(() => { threads.r1 = { ...OPEN, is_winner: true, can_send_free_text: true, knows_client: true }; threads.r2 = threads.r1; });

  it("keeps the text and says why when a message is refused", async () => {
    post.mockRejectedValue(new PortalApiError(409, "This conversation is closed: your offer is no longer live."));
    await show();
    await set(q<HTMLTextAreaElement>("textarea"), "Hello");
    await click(button("Send"));
    expect(q("[role='alert']").textContent).toContain("your offer is no longer live");
    expect(q<HTMLTextAreaElement>("textarea").value).toBe("Hello");
  });

  it("never leaves a message written for one client in the box for another", async () => {
    await show("r1");
    await set(q<HTMLTextAreaElement>("textarea"), "Dear Asha");
    await show("r2");
    expect(q<HTMLTextAreaElement>("textarea").value).toBe("");
  });
});
