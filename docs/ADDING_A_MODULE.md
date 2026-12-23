# Adding a module

The institution portal is a lending lifecycle, modelled on a core banking
origination flow:

| Stage | What happens | Today |
|---|---|---|
| Origination | Find a request, make an offer, answer the client | Requests, Bids, Autobid, Messages |
| Authorisation | Second pair of eyes (maker-checker) | Approvals: Offers to clients, Credit decisions, Team and setup, Autobid changes |
| Fulfilment | Accepted offer becomes a deal, is processed, and is booked in the bank's core system | Deals: overview, documents, signatures, booking, messages |
| Servicing | Booked loan is serviced | *(no module yet)* |
| Reports | Performance | Analytics |
| Configuration | Product factory, templates, team, integrations | Setup |

Features plug into that lifecycle through **one manifest**. The menu, page finder
(Ctrl K), router, approval queues, Setup, dashboard, deal page and deal lifecycle
strip read the registry (`src/app/registry/nav.ts` builds the menus); none of them
name a feature.

## Steps

1. **Permission.** Add the module key to `MODULE_CATALOGUE` in
   `src/shared/lib/modules.ts` (set `embeddedIn` if it is only a tab inside
   another page). Grant it in a portal-api migration to the groups that need
   it: `portal_admin.user_groups` (system groups) and `institution."group"`
   (custom groups). Keys are stored in those arrays; never rename one without
   a migration. (`catalog.module` is a legacy table nothing reads; don't use it.)
   If the backend checks the key, read live group permissions
   (`institution.current_member_ctx_v2()`), not the JWT, so a grant works
   without signing out.
2. **Manifest.** Create `src/institution/<feature>/manifest.tsx` exporting a
   `ModuleManifest` (`src/app/registry/types.ts`). Pick its `stage` and declare
   only the extension points it uses:

   | Extension point | Appears as |
   |---|---|
   | `routes` | Pages. Wrapped in `RequireModule` when `moduleKey` is set |
   | `nav` | Menu item under the module's stage, with an optional count |
   | `inboxQueues` | A page under Approvals (`/inbox?section=<key>`), with a pending count |
   | `setupSections` | A page in the Setup menu (`/setup?section=<key>`), in one of its groups |
   | `dealTabs` | A tab on every deal page |
   | `dealSteps` | A step in every deal's lifecycle strip |

3. **Register.** Add the manifest to `FEATURE_MODULES` in
   `src/app/registry/features.ts`.
4. **Grant.** Covered by the migration in step 1; admins can adjust groups later.

Run `npm test`: `registry.test.ts` fails if the manifest references an unknown
key, collides with another module, points nav at a missing route, or leaves a
catalogue key with no surface.

## Rules

- Pages are `lazy()` imports in the manifest, so a module costs nothing until
  opened.
- Count and step hooks receive `enabled`; pass it to the query so users
  without the module make no calls (they would 403).
- Every page renders through `PageFrame` and starts with `SectionHeader`. Records people
  look through use `shared/ui/list/DataList`; tabs use `SectionTabs` with `useUrlTab`.
- Each menu entry needs `about` (one line) and an `iconKey` from `shared/shell/icons.tsx`.
- `/inbox?section=` and `/setup?section=` addresses are sent by portal-api in
  notifications. Never change them.
- No redirects for renamed routes before go-live: rename and fix the links.

## Worked example: booking (Oct 2026)

`src/institution/booking/manifest.tsx` — one file adds a **Booking** tab and a
**Booked** step to every deal.
Backend: portal-api `db/025_deal_booking.sql` + `app/core/booking.py`.

## Example: a servicing module

```tsx
export const servicingModule: ModuleManifest = {
  id: 'servicing',
  stage: 'servicing',
  routes: [{ path: '/loans', moduleKey: 'inst:servicing', element: <LoanBook /> }],
  nav: [{ label: 'Loan book', path: '/loans', iconKey: 'Handshake', about: 'Booked loans, and which are in arrears.',
          moduleKeys: ['inst:servicing'], order: 10, useBadge: useArrearsCount }],
  dealSteps: [{ key: 'disbursed', label: 'Disbursed', moduleKey: 'inst:servicing', order: 50, useStep: useDisbursementStep }],
}
```

That one file adds a **Servicing** group to the menu, with how many
loans are in arrears, and a **Disbursed** step to every deal.
