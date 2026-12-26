# How the portal fits together

```
 browser ── <bank>.portal*.ficium.net ──► Cloudflare Worker ─┬─ static files
    │                                                        └─ /auth/*  ◄──► Keycloak (the bank's realm)
    │
    └── portal-api*.ficium.net ──► Cloudflare Tunnel ──► ficium-portal-api (Railway) ──► Portal DB (Postgres)
```

## Signing in

1. **Sign in** goes to `/auth/login` on the Worker, which sends the browser to Keycloak: password, then the second factor.
2. Keycloak returns to the Worker. The refresh token goes into a sealed cookie that page code cannot read.
3. The page asks `/auth/refresh` for an access token. It lasts five minutes and is kept for this tab only.
4. Bank, role and permissions are not in the token. They come from the API's `GET /session`.

A bank's own address leads to that bank's realm. Nothing about it is set here: the Worker works out the client secret from
one root, as the API does when it makes the realm (ADR 0009).

| The answer to `/auth/refresh` | What happens |
|---|---|
| A token | Work goes on. Several calls at once share one refresh |
| 401 | The session is over: the sign-in page, and back to the same page afterwards |
| 502, or none | Nobody is signed out. The token in hand is used up first; then the page says Ficium can't be reached |

## Who may do what

`GET /members/my-group` gives the person's permissions, and `/v1/entitlements/me` the bank's licence. The menus, the page
finder and the route guards use both. They only decide what to show: the API checks every call, and row rules in the
database keep banks apart.

## Data

- `portalApi` attaches the token, ends a call that gets no answer, and turns refusals into the sentence the API gave.
- React Query keeps answers. Lists that change by themselves refresh every 30 or 60 seconds, and every 5 minutes while the
  tab is hidden (`shared/lib/polling.ts`).
- A bank may have its own copy of the API (ficium-infra ADR 0012). `deploy/*.env` says which. The page picks it by the
  address it was opened on.

## Modules

A module is one folder and one manifest: its routes, menu entries, approval queues, setup pages and deal tabs. Menus and
router read the registry and name no module. Pages load when they are opened.
