// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const script = new URL("./write-runtime-config.mjs", import.meta.url).pathname;
const ok = {
  VITE_PORTAL_API_URL: "https://mcb-api-uat.ficium.net/",
};

function run(env) {
  const dir = mkdtempSync(join(tmpdir(), "cfg-"));
  try {
    execFileSync("node", [script, dir], { env: { PATH: process.env.PATH, ...env }, stdio: "pipe" });
    return { ok: true, out: readFileSync(join(dir, "config.js"), "utf8") };
  } catch (e) {
    return { ok: false, err: String(e.stderr) };
  }
}

describe("write-runtime-config", () => {
  it("writes only allowlisted public values, normalised to origins", () => {
    const r = run({ ...ok, PORTAL_SUPABASE_SERVICE_KEY: "should-never-appear" });
    expect(r.ok).toBe(true);
    expect(r.out).toContain('"apiUrl": "https://mcb-api-uat.ficium.net"');
    expect(r.out).not.toContain("should-never-appear");
  });

  it("refuses URLs carrying credentials", () => {
    expect(run({ ...ok, VITE_PORTAL_API_URL: "https://user:pw@api-uat.ficium.net" }).ok).toBe(false);
  });

  it("refuses non-https URLs and missing required values", () => {
    expect(run({ ...ok, VITE_PORTAL_API_URL: "http://api.ficium.net" }).ok).toBe(false);
    expect(run({ ...ok, VITE_PORTAL_API_URL: "" }).ok).toBe(false);
  });

  it("writes no sign-in address or mode (sign-in is always the Worker -> Keycloak)", () => {
    const r = run({ ...ok, VITE_AUTH_URL: "https://auth-uat.ficium.net", VITE_AUTH_MODE: "keycloak" });
    expect(r.out).not.toContain("auth");
  });

  const own = { ...ok, BANKS_OWN_API: "absa, mcb", BANK_API_URL: "https://{bank}-api-uat.ficium.net", BANK_HOST_SUFFIX: ".portal-uat.ficium.net" };
  it("names the banks with their own copy, and writes nothing about it when there are none", () => {
    expect(run(own).out).toContain('"banksOwnApi": [\n    "absa",\n    "mcb"\n  ]');
    expect(run({ ...own, BANKS_OWN_API: "" }).out).not.toContain("bankApiUrl");
  });

  it.each([
    ["somebody else's host", { BANK_API_URL: "https://{bank}-api.example.com" }],
    ["one address for all", { BANK_API_URL: "https://api-uat.ficium.net" }],
    ["no address", { BANK_API_URL: "" }],
    ["http", { BANK_API_URL: "http://{bank}-api-uat.ficium.net" }],
    ["no portal address", { BANK_HOST_SUFFIX: "" }],
    ["a name that is not one", { BANKS_OWN_API: "absa,Big Bank" }],
  ])("refuses %s", (_what, over) => {
    expect(run({ ...own, ...over }).ok).toBe(false);
  });
});
