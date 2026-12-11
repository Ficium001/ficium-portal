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
});
