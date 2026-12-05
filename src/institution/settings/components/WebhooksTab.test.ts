import { describe, it, expect } from "vitest";
import { byGroup, defaultEvents } from "./WebhooksTab";
import type { WebhookEventInfo } from "@/institution/types/institution";

const ev = (key: string, group: string): WebhookEventInfo =>
  ({ key, group, label: key, description: `${key}.` });
const catalog = [
  ev("request.new", "Marketplace"), ev("bid.accepted", "Marketplace"),
  ev("deal.booked", "Deals"),
  ev("approval.requested", "Approvals"), ev("esign.completed", "E-signature"),
];

describe("Webhook events (catalog from portal-api)", () => {
  it("new webhooks start with marketplace and deal events; approvals and e-sign are opt-in", () => {
    expect(defaultEvents(catalog)).toEqual(["request.new", "bid.accepted", "deal.booked"]);
  });

  it("groups in the server's order", () => {
    expect(byGroup(catalog).map(([g, list]) => [g, list.length])).toEqual([
      ["Marketplace", 2], ["Deals", 1], ["Approvals", 1], ["E-signature", 1],
    ]);
  });

  it("an empty or unloaded catalog selects nothing", () => {
    expect(defaultEvents([])).toEqual([]);
    expect(byGroup([])).toEqual([]);
  });
});
