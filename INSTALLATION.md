# Install, deploy, move

## Settings

**Of the pages.** Public: they end up in the browser. The build holds none; `scripts/write-runtime-config.mjs dist` writes
them to `config.js` when it is deployed, from `deploy/<environment>.env`.

| | |
|---|---|
| `VITE_PORTAL_API_URL` | The API |
| `BANKS_OWN_API`, `BANK_API_URL`, `BANK_HOST_SUFFIX` | Banks with their own copy of the API. Empty: they all share one |

**Of the Worker** (`wrangler.jsonc`, and Doppler `ficium-portal` for the secrets). Without the first four, `/auth/*`
answers 404 and nobody can sign in.

| | |
|---|---|
| `KC_ISSUER`, `KC_CLIENT_ID` | The shared Keycloak realm, and this site's client |
| `KC_CLIENT_SECRET` | Its secret |
| `SESSION_KEY` | Seals the cookie: `openssl rand -base64 32` |
| `BANK_HOST_SUFFIX` | `.portal-uat.ficium.net`: the part of a bank's address after its name |
| `KC_CLIENT_SECRET_ROOT` | The banks' realms. The same value as `KEYCLOAK_PORTAL_CLIENT_ROOT` in `ficium-portal-api` |

## Deploy

A push to `main` puts it on UAT (`.github/workflows/deploy-cloudflare.yml`). By hand: `npm run build`, then
`npm run deploy:uat`.

A new bank's address needs a line in `wrangler.jsonc`, under `routes`.

## Moving to another host

1. **Pages.** `npm run build`, write `config.js`, and serve `dist/` with `index.html` for unknown paths and the headers in
   `public/_headers`.
2. **Sign-in.** `/auth/*` on the same address must reach `worker/index.ts`. It is one function from a `Request` to a
   `Response` and uses web standards only, so Node, Deno, Bun or another edge host can run it.
3. **The API.** Another address means one line in `deploy/<environment>.env`, the same address in the
   `Content-Security-Policy` of `public/_headers`, and the portal's address in the API's allowed origins.

## When something is wrong

| What you see | Look at |
|---|---|
| "We can't reach Ficium" | The API's `/health/database` and `/health/sign-in` |
| Sign-in returns "unavailable" | Keycloak, or a missing secret on the Worker |
| Calls fail and the console says CORS | The portal's address is not one the API allows (`allowed_origin_regex` in `ficium-portal-api`) |
