#!/usr/bin/env node
/**
 * Writes <dist>/config.js for one environment, at deploy time, from the
 * environment variables Doppler provides. The JS bundle itself is not
 * rebuilt, so the build that passed UAT is the build that reaches production.
 *
 *   node scripts/write-runtime-config.mjs dist
 *
 * Only the allowlisted PUBLIC keys below are ever written, and the script
 * accepts only https URLs without credentials, because config.js is served
 * to every visitor.
 */
import { writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const KEYS = {
  apiUrl: { env: "VITE_PORTAL_API_URL", kind: "url", required: true },
};

/** Banks with their own copy of the API (src/shared/lib/config.ts). All three, or none. */
function ownCopies(env) {
  const banks = (env.BANKS_OWN_API ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!banks.length) return {};
  const pattern = (env.BANK_API_URL ?? "").trim().replace(/\/$/, ""), suffix = (env.BANK_HOST_SUFFIX ?? "").trim();
  for (const b of banks) if (!/^[a-z][a-z0-9-]{1,28}[a-z0-9]$/.test(b) || b === "shared") fail(`BANKS_OWN_API: "${b}" is not a bank`);
  // Only our own hosts: the page's content security policy allows no others, and a sign-in goes with every call.
  if (!/^https:\/\/\{bank\}[a-z0-9-]*\.ficium\.net$/.test(pattern)) fail("BANK_API_URL must be https://{bank}....ficium.net");
  if (!/^\.[a-z0-9.-]+\.ficium\.net$/.test(suffix)) fail("BANK_HOST_SUFFIX must be .<something>.ficium.net");
  return { banksOwnApi: [...new Set(banks)], bankApiUrl: pattern, bankHostSuffix: suffix };
}

function checkEnum(name, value, values) {
  if (!values.includes(value)) fail(`${name} must be one of ${values.join(", ")}`);
  return value;
}

function fail(msg) {
  console.error(`write-runtime-config: ${msg}`);
  process.exit(1);
}

function checkUrl(name, value) {
  let u;
  try { u = new URL(value); } catch { fail(`${name} is not a URL`); }
  if (u.protocol !== "https:") fail(`${name} must be https`);
  if (u.username || u.password) fail(`${name} must not contain credentials`);
  return u.origin;
}

function checkPublishableKey(name, value) {
  if (/^sb_secret_/.test(value)) fail(`${name} is a Supabase SECRET key; refusing to publish it`);
  if (value.split(".").length === 3) {
    // Legacy JWT key: only the anon role is public.
    let role;
    try {
      role = JSON.parse(Buffer.from(value.split(".")[1], "base64url").toString("utf8")).role;
    } catch { fail(`${name} is not a valid key`); }
    if (role !== "anon") fail(`${name} has role "${role}"; only the anon key may be published`);
  } else if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(value)) {
    fail(`${name} is not a Supabase publishable key`);
  }
  return value;
}

const dist = process.argv[2];
if (!dist || !existsSync(dist)) fail(`build directory "${dist ?? ""}" not found (run the build first)`);

const out = {};
for (const [key, spec] of Object.entries(KEYS)) {
  const value = (process.env[spec.env] ?? "").trim();
  if (!value) {
    if (spec.required) fail(`${spec.env} is not set`);
    continue;
  }
  out[key] =
    spec.kind === "url" ? checkUrl(spec.env, value)
    : spec.kind === "enum" ? checkEnum(spec.env, value, spec.values)
    : checkPublishableKey(spec.env, value);
}
Object.assign(out, ownCopies(process.env));

const body =
  "// Generated at deploy by scripts/write-runtime-config.mjs. Public values only.\n" +
  `window.__FICIUM_CONFIG__ = Object.freeze(${JSON.stringify(out, null, 2)});\n`;
writeFileSync(join(dist, "config.js"), body);
console.log(`write-runtime-config: wrote ${Object.keys(out).join(", ")} to ${join(dist, "config.js")}`);
