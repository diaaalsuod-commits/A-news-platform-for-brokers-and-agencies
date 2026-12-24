# Endpoints of the API

Generated from the registered routes by `apps/api/tests/feature/middleware/endpoints.e2e.test.ts`; do not edit it
by hand. The test fails when this file and the routes differ. To write it again, in `apps/api`:
`pnpm exec vitest run tests/feature/middleware/endpoints.e2e.test.ts -u`.

123 routes under `/api/v1`: 49 GET, 74 that change state, 9 public.

The same test calls every route (NFR-09, FR-ACC-04, SRS 3.3): each allowed role passes the role check, every
other role gets 403, a call with no session gets 401, and a state-changing call with no CSRF token gets 403.
"Redis down" is what a limited route answers when its counter cannot be read.

| Method | Path | Roles | Scoping | Rate limit | Redis down | CSRF token |
| --- | --- | --- | --- | --- | --- | --- |
| GET | `/admin/agencies` | Platform Admin | Whole platform | — | — | — |
| POST | `/admin/agencies` | Platform Admin | Whole platform | — | — | Required |
| GET | `/admin/agencies/:id` | Platform Admin | Whole platform | — | — | — |
| PATCH | `/admin/agencies/:id` | Platform Admin | Whole platform | — | — | Required |
| GET | `/admin/agencies/:id/invitations` | Platform Admin | Whole platform | — | — | — |
| POST | `/admin/agencies/:id/invitations` | Platform Admin | Whole platform | — | — | Required |
| POST | `/admin/agencies/:id/reactivate` | Platform Admin | Whole platform | — | — | Required |
| POST | `/admin/agencies/:id/suspend` | Platform Admin | Whole platform | — | — | Required |
| GET | `/admin/currencies` | Platform Admin | Whole platform | — | — | — |
| PATCH | `/admin/currencies/:code` | Platform Admin | Whole platform | — | — | Required |
| GET | `/admin/currencies/:code/rates` | Platform Admin | Whole platform | — | — | — |
| POST | `/admin/currencies/:code/rates` | Platform Admin | Whole platform | — | — | Required |
| POST | `/admin/invitations/:id/cancel` | Platform Admin | Whole platform | — | — | Required |
| POST | `/admin/invitations/:id/resend` | Platform Admin | Whole platform | — | — | Required |
| GET | `/admin/reference/:kind` | Platform Admin | Whole platform | — | — | — |
| POST | `/admin/reference/:kind` | Platform Admin | Whole platform | — | — | Required |
| GET | `/admin/reference/:kind/:id` | Platform Admin | Whole platform | — | — | — |
| PATCH | `/admin/reference/:kind/:id` | Platform Admin | Whole platform | — | — | Required |
| DELETE | `/admin/reference/:kind/:id` | Platform Admin | Whole platform | — | — | Required |
| GET | `/admin/settings` | Platform Admin | Whole platform | — | — | — |
| PATCH | `/admin/settings` | Platform Admin | Whole platform | — | — | Required |
| GET | `/admin/staff` | Platform Admin | Whole platform | — | — | — |
| GET | `/admin/staff/:id` | Platform Admin | Whole platform | — | — | — |
| POST | `/admin/staff/:id/deactivate` | Platform Admin | Whole platform | — | — | Required |
| POST | `/admin/staff/:id/reactivate` | Platform Admin | Whole platform | — | — | Required |
| PATCH | `/admin/staff/:id/role` | Platform Admin | Whole platform | — | — | Required |
| POST | `/admin/staff/invitations` | Platform Admin | Whole platform | — | — | Required |
| GET | `/agency/branding` | Broker, Agency Admin | Own agency | — | — | — |
| PUT | `/agency/branding` | Agency Admin | Own agency | — | — | Required |
| GET | `/agency/branding/logo` | Broker, Agency Admin | Own agency | — | — | — |
| PUT | `/agency/branding/logo` | Agency Admin | Own agency | — | — | Required |
| DELETE | `/agency/branding/logo` | Agency Admin | Own agency | — | — | Required |
| GET | `/agency/invitations` | Agency Admin | Own agency | — | — | — |
| POST | `/agency/invitations` | Agency Admin | Own agency | — | — | Required |
| POST | `/agency/invitations/:id/cancel` | Agency Admin | Own agency | — | — | Required |
| POST | `/agency/invitations/:id/resend` | Agency Admin | Own agency | — | — | Required |
| GET | `/agency/members` | Agency Admin | Own agency | — | — | — |
| GET | `/agency/members/:id` | Agency Admin | Own agency | — | — | — |
| PATCH | `/agency/members/:id/role` | Agency Admin | Own agency | — | — | Required |
| PATCH | `/agency/members/:id/status` | Agency Admin | Own agency | — | — | Required |
| POST | `/assistant/messages` | Broker, Agency Admin | Own conversation | 30 per user in 60 min | 503 | Required |
| POST | `/auth/activate` | Public | The emailed link | 20 per address in 15 min; 10 per link in 15 min | 503 | Required |
| GET | `/auth/csrf` | Public | No data | — | — | — |
| POST | `/auth/forgot` | Public | No data | 10 per address in 15 min; 3 per email in 60 min | 503 | Required |
| GET | `/auth/invitations/:token` | Public | The emailed link | 20 per address in 15 min; 10 per link in 15 min | 503 | — |
| POST | `/auth/login` | Public | No data | 50 per address in 15 min; 10 per email in 15 min | allowed | Required |
| POST | `/auth/logout` | Public | No data | — | — | Required |
| POST | `/auth/reset` | Public | The emailed link | 20 per address in 15 min; 5 per link in 15 min | 503 | Required |
| GET | `/catalogs` | Broker, Agency Admin | Own catalogs | — | — | — |
| POST | `/catalogs` | Broker, Agency Admin | Own catalogs | — | — | Required |
| GET | `/catalogs/:catalogId` | Broker, Agency Admin | Own catalogs | — | — | — |
| PATCH | `/catalogs/:catalogId` | Broker, Agency Admin | Own catalogs | — | — | Required |
| DELETE | `/catalogs/:catalogId` | Broker, Agency Admin | Own catalogs | — | — | Required |
| POST | `/catalogs/:catalogId/duplicate` | Broker, Agency Admin | Own catalogs | — | — | Required |
| POST | `/catalogs/:catalogId/generate` | Broker, Agency Admin | Own catalogs | — | — | Required |
| POST | `/catalogs/:catalogId/items` | Broker, Agency Admin | Own catalogs | — | — | Required |
| PATCH | `/catalogs/:catalogId/items/:itemId` | Broker, Agency Admin | Own catalogs | — | — | Required |
| DELETE | `/catalogs/:catalogId/items/:itemId` | Broker, Agency Admin | Own catalogs | — | — | Required |
| PUT | `/catalogs/:catalogId/items/order` | Broker, Agency Admin | Own catalogs | — | — | Required |
| GET | `/catalogs/:catalogId/versions/:versionNo` | Broker, Agency Admin | Own catalogs | — | — | — |
| POST | `/catalogs/:catalogId/versions/:versionNo/retry` | Broker, Agency Admin | Own catalogs | — | — | Required |
| POST | `/contacts/:contactId/reveal` | Broker, Agency Admin | Own agency (logged) | 20 per user in 15 min | 503 | Required |
| GET | `/content/areas` | Data Operator | All content | — | — | — |
| POST | `/content/areas` | Data Operator | All content | — | — | Required |
| GET | `/content/areas/:id` | Data Operator | All content | — | — | — |
| PATCH | `/content/areas/:id` | Data Operator | All content | — | — | Required |
| DELETE | `/content/areas/:id` | Data Operator | All content | — | — | Required |
| GET | `/content/developers` | Data Operator | All content | — | — | — |
| POST | `/content/developers` | Data Operator | All content | — | — | Required |
| GET | `/content/developers/:id` | Data Operator | All content | — | — | — |
| PATCH | `/content/developers/:id` | Data Operator | All content | — | — | Required |
| DELETE | `/content/developers/:id` | Data Operator | All content | — | — | Required |
| GET | `/content/developers/:id/logo` | Data Operator | All content | — | — | — |
| PUT | `/content/developers/:id/logo` | Data Operator | All content | — | — | Required |
| DELETE | `/content/developers/:id/logo` | Data Operator | All content | — | — | Required |
| GET | `/content/projects` | Data Operator | All content | — | — | — |
| POST | `/content/projects` | Data Operator | All content | — | — | Required |
| GET | `/content/projects/:id` | Data Operator | All content | — | — | — |
| PATCH | `/content/projects/:id` | Data Operator | All content | — | — | Required |
| POST | `/content/projects/:id/archive` | Data Operator | All content | — | — | Required |
| POST | `/content/projects/:id/publish` | Data Operator | All content | — | — | Required |
| POST | `/content/projects/:id/restore` | Data Operator | All content | — | — | Required |
| POST | `/content/projects/:id/unpublish` | Data Operator | All content | — | — | Required |
| POST | `/content/projects/:id/verify` | Data Operator | All content | — | — | Required |
| GET | `/content/projects/:projectId/media` | Data Operator | All content, inside its project | — | — | — |
| POST | `/content/projects/:projectId/media` | Data Operator | All content, inside its project | — | — | Required |
| PATCH | `/content/projects/:projectId/media/:mediaId` | Data Operator | All content, inside its project | — | — | Required |
| DELETE | `/content/projects/:projectId/media/:mediaId` | Data Operator | All content, inside its project | — | — | Required |
| GET | `/content/projects/:projectId/media/:mediaId/file` | Data Operator | All content, inside its project | — | — | — |
| GET | `/content/projects/:projectId/payment-plans` | Data Operator | All content, inside its project | — | — | — |
| POST | `/content/projects/:projectId/payment-plans` | Data Operator | All content, inside its project | — | — | Required |
| GET | `/content/projects/:projectId/payment-plans/:planId` | Data Operator | All content, inside its project | — | — | — |
| PUT | `/content/projects/:projectId/payment-plans/:planId` | Data Operator | All content, inside its project | — | — | Required |
| DELETE | `/content/projects/:projectId/payment-plans/:planId` | Data Operator | All content, inside its project | — | — | Required |
| POST | `/content/projects/:projectId/payment-plans/:planId/default` | Data Operator | All content, inside its project | — | — | Required |
| GET | `/content/projects/:projectId/units` | Data Operator | All content, inside its project | — | — | — |
| POST | `/content/projects/:projectId/units` | Data Operator | All content, inside its project | — | — | Required |
| GET | `/content/projects/:projectId/units/:unitId` | Data Operator | All content, inside its project | — | — | — |
| PATCH | `/content/projects/:projectId/units/:unitId` | Data Operator | All content, inside its project | — | — | Required |
| DELETE | `/content/projects/:projectId/units/:unitId` | Data Operator | All content, inside its project | — | — | Required |
| GET | `/content/projects/needs-verification` | Data Operator | All content | — | — | — |
| GET | `/content/reference/:kind` | Data Operator | All content | — | — | — |
| GET | `/content/sales-contacts` | Data Operator | All content | — | — | — |
| POST | `/content/sales-contacts` | Data Operator | All content | — | — | Required |
| GET | `/content/sales-contacts/:id` | Data Operator | All content | — | — | — |
| PATCH | `/content/sales-contacts/:id` | Data Operator | All content | — | — | Required |
| GET | `/currencies` | Broker, Agency Admin, Data Operator, Platform Admin | Shared list | — | — | — |
| GET | `/files/*key` | Public | The signed link | — | — | — |
| GET | `/health` | Public | No data | — | — | — |
| GET | `/map/filter-options` | Broker, Agency Admin | Published content | — | — | — |
| GET | `/map/projects` | Broker, Agency Admin | Published content | — | — | — |
| GET | `/map/projects/count` | Broker, Agency Admin | Published content | — | — | — |
| GET | `/me` | Broker, Agency Admin, Data Operator, Platform Admin | Own account | — | — | — |
| PATCH | `/me` | Broker, Agency Admin, Data Operator, Platform Admin | Own account | — | — | Required |
| POST | `/me/password` | Broker, Agency Admin, Data Operator, Platform Admin | Own account | 5 per user in 15 min | 503 | Required |
| GET | `/me/photo` | Broker, Agency Admin, Data Operator, Platform Admin | Own account | — | — | — |
| PUT | `/me/photo` | Broker, Agency Admin, Data Operator, Platform Admin | Own account | — | — | Required |
| DELETE | `/me/photo` | Broker, Agency Admin, Data Operator, Platform Admin | Own account | — | — | Required |
| PATCH | `/me/preferences` | Broker, Agency Admin, Data Operator, Platform Admin | Own account | — | — | Required |
| GET | `/projects/:projectId` | Broker, Agency Admin | Published content | — | — | — |
| GET | `/projects/:projectId/units` | Broker, Agency Admin | Published content | — | — | — |
| GET | `/projects/:projectId/units/:unitId` | Broker, Agency Admin | Published content | — | — | — |
| GET | `/search` | Broker, Agency Admin | Published content | — | — | — |

## Scoping

| Scoping | Why | Tests (`apps/api/tests`) |
| --- | --- | --- |
| Own catalogs | Each catalog belongs to its owner (BR-12). Another user's catalog is 404, also inside the same agency and for an Agency Admin. | `feature/catalog/catalog.e2e.test.ts`: "BR-12 FR-CAT-07 another user cannot see…" |
| Own agency | The agency comes from the session, never from the request. Another agency's member or invitation is 404. | `feature/agency/agency-access.e2e.test.ts`: "FR-AGY-03 another agency's member is not in…"<br>`feature/agency/agency-access.e2e.test.ts`: "FR-AGY-04 another agency's member cannot be…"<br>`feature/agency/agency-access.e2e.test.ts`: "FR-AGY-02 another agency's invitation is not…"<br>`feature/agency/agency-access.e2e.test.ts`: "FR-AGY-01 an Agency Admin sees and edits only…"<br>`feature/agency/agency-access.e2e.test.ts`: "FR-AGY-02 an invitation always goes into…" |
| Own agency (logged) | Sales contacts are the same for every agency. The user and the agency written in the reveal log come from the session, and the agency must be active (BR-10). | `feature/contacts/contact-reveal.e2e.test.ts`: "NFR-09 the agency comes from the session…"<br>`feature/contacts/contact-reveal.e2e.test.ts`: "BR-10 a broker of an agency suspended…" |
| Own account | No route takes a user id, so there is no other account to ask for. | `feature/auth/account.e2e.test.ts`: "NFR-09 every role edits only its own account…" |
| Own conversation | The answers are of published content, the same for every agency (BR-08). A conversation is kept under its user, so another user's id finds nothing. The agency must be active. | `feature/assistant/assistant.e2e.test.ts`: "NFR-09 another user's conversation is never…"<br>`feature/assistant/assistant.e2e.test.ts`: "BR-13 an agency suspended meanwhile…"<br>`feature/assistant/assistant.e2e.test.ts`: "BR-08 a draft project is not known…" |
| Published content | Not scoped: published projects are the same for every agency. A draft or archived project is 404 (BR-08). | `feature/explore/explore.e2e.test.ts`: "NFR-09 published projects are global content…"<br>`feature/explore/explore.e2e.test.ts`: "BR-08 drafts and archived projects never appear…"<br>`feature/projects/project-query.e2e.test.ts`: "NFR-09 projects are global content…"<br>`feature/projects/project-query.e2e.test.ts`: "FR-PRJ-01 BR-08 a draft, an archived…" |
| All content | Not scoped: content belongs to no agency and no owner, and every Data Operator edits all of it. | `feature/content/content-access.e2e.test.ts`: "covers all 44 endpoints…" |
| All content, inside its project | Not scoped to a user, but the item must belong to the project in the address; through another project it is 404. | `feature/content/content-media.e2e.test.ts`: "NFR-09 a media file is not read, changed or…"<br>`feature/content/content-payment-plans.e2e.test.ts`: "a plan of another project answers…"<br>`feature/content/content-units.e2e.test.ts`: "a unit of another project answers 404…" |
| Whole platform | Not scoped: the Platform Admin manages every agency, the staff, the reference data and the settings. | `feature/admin/admin-access.e2e.test.ts`: "is refused %s %s with 403…"<br>`feature/admin/admin-staff.e2e.test.ts`: "FR-ADM-03 agency users are not staff…" |
| Shared list | Not scoped: the enabled display currencies are the same for everybody. | `feature/auth/account.e2e.test.ts`: "FR-ACC-06 GET /currencies lists the enabled…" |
| The emailed link | No session: the single-use token of the email names the account. It expires, and only its hash is stored. | `feature/auth/account.e2e.test.ts`: "FR-ACC-01 a used link is refused…"<br>`feature/auth/account.e2e.test.ts`: "FR-ACC-03 a used link fails…" |
| The signed link | No session: the signature covers the file and its expiry (five to ten minutes), and only an answer to a logged-in user carries one. A catalog's PDF link is given to its owner only. | `feature/files/files-download.e2e.test.ts`: "SRS 3.2 an expired, changed or unsigned link…" |
| No data | Before a login there is nothing to scope. Login and "forgot password" answer the same for a known and an unknown email. | `feature/auth/auth.e2e.test.ts`: "FR-ACC-02 the login error does not reveal…"<br>`feature/auth/account.e2e.test.ts`: "FR-ACC-03 the reset form answers the same way…"<br>`feature/health/health.e2e.test.ts`: "answers without a login…" |
