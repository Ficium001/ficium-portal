# Ficium Portal

Where banks work: they see requests, make offers, approve them with a second person, and carry accepted deals to booking.
Ficium's own staff use the admin sites (`ficium-admin`) instead.

| | |
|---|---|
| Address | [portal-uat.ficium.net](https://portal-uat.ficium.net) (UAT), and one for each bank: `<bank>.portal-uat.ficium.net` |
| Pages | React 19, TypeScript, Vite 8, Tailwind 4, React Query 5 |
| Sign-in | Keycloak, one realm for each bank, with a second factor. Through a small Worker (`worker/index.ts`) |
| Data | `ficium-portal-api` and nothing else |
| Hosting | Cloudflare Workers. Settings in Doppler |

## Start

```bash
npm ci
cp .env.example .env    # which API to use
npm run dev             # http://localhost:5173
```

That shows the public pages. Signing in needs two more things: the Worker (`npm run build && npx wrangler dev --env uat`,
with the secrets from [INSTALLATION.md](INSTALLATION.md) in `.dev.vars`), and a Keycloak that knows your address. UAT's only
knows UAT, so run your own from `ficium-identity`.

Before you push: `npx tsc -b && npm run lint && npm test && npm run build`. CI runs the same, and more.

## Where things are

| Folder | What |
|---|---|
| `src/app` | Routes, and the registry that builds the menus from each module's manifest ([ADDING_A_MODULE.md](docs/ADDING_A_MODULE.md)) |
| `src/institution/<module>` | One folder for each module: requests, offers, approvals, deals, setup… |
| `src/public/esign` | The page a signer opens from an email. No sign-in |
| `src/shared` | What modules share. `shared/lib/portalApi.ts` makes every call, `shared/ui` is the design system |
| `worker` | Sign-in with Keycloak. The refresh token never reaches the page |

## Rules

- **The API decides.** The menu hides what a person's group may not use, but the API and the database refuse it.
- **A change is a request.** Whatever matters needs a second person. Nobody approves their own.
- **"Can't reach" is not "signed out".** Only Keycloak saying so ends a session (`shared/lib/ficiumAuth.ts`). When Ficium
  does not answer, the page says that and waits.
- **No bank by name in the code.** What differs between banks is a setting.

## More

| | |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | How it fits together |
| `ficium-portal-api` | The API and the database |
| `ficium-infra`, `docs/architecture` and `docs/adr` | The whole platform, and why it is built this way |
| `ficium-docs` | The Knowledge Centre: every table and column, and process flowcharts |
| [docs/archive](docs/archive/README.md) | How it was. Not maintained |
