# catalog

**Purpose.** The branded PDF catalogs a broker makes for a client (SRS 4.8: FR-CAT, UC-03). Built in
Phase 7: P7.1 is the API below; the PDFs are drawn by `apps/pdf-worker` (P7.2) from the jobs this
area puts on the `catalog-pdf` queue. Every catalog is private to the broker who made it (BR-12).

## Tables it owns

| Table              | What a row is                                                       |
| ------------------ | ------------------------------------------------------------------- |
| `catalogs`         | One catalog of one broker, with its settings; `deleted_at` hides it |
| `catalog_items`    | One project of it (no unit), or one unit under its project          |
| `catalog_versions` | One generated PDF of it: status, progress, frozen `snapshot`, file  |

`catalog_items.payment_plan_id` is ON DELETE SET NULL and `unit_id` ON DELETE RESTRICT (migration 0004).
The PDF worker writes the status, progress, attempts, error code, file and generation time of
`catalog_versions`; everything else is written here.

## Files

| Folder                         | Files                  | Role                                                           |
| ------------------------------ | ---------------------- | -------------------------------------------------------------- |
| `src/controllers/catalog/`     | `catalog.controller.ts` | HTTP only: routes, roles, validation, language                 |
| `src/services/catalog/`        | `catalog.service.ts`   | Use cases: catalogs, items, versions, the snapshot reads        |
| `src/repositories/catalog/`    | `catalog.repository.ts` | The SQL, every catalog read scoped to its owner                |
| `src/policies/catalog/`        | `item.policy.ts`       | Items as projects with their units; positions; a valid order    |
|                                | `snapshot.policy.ts`   | The frozen snapshot: only what the PDF prints                   |
|                                | `version.policy.ts`    | Running, lost (10 minutes), retry, error codes, job ids         |
| `src/models/catalog/`          | `catalog.model.ts`     | The three tables in Drizzle                                     |
| `src/providers/`               | `catalog.module.ts`    | Nest wiring: `CatalogModule`                                    |

Contracts are in `packages/contracts/src/catalog.ts`, the snapshot schema (`catalogSnapshotSchema`)
included, which the PDF worker parses too.

## Endpoints

All under `/api/v1/catalogs`, `@Roles('broker', 'agency_admin')`. Another user's catalog, a deleted
one and an unknown id are the same 404.

| Method and path                                 | What it does                                                     | IDs                 |
| ----------------------------------------------- | ---------------------------------------------------------------- | ------------------- |
| `POST /catalogs`                                | New catalog; language and currency from the preferences  | FR-CAT-01           |
| `GET /catalogs?q&page&pageSize`                 | The library: counts and the last version; `q` on title and client | FR-CAT-07           |
| `GET /catalogs/:id`                             | The builder: settings, items by project (orphans marked), versions | FR-CAT-01 to 06    |
| `PATCH /catalogs/:id`                           | Rename, client name and settings                                 | FR-CAT-03, FR-CAT-07 |
| `DELETE /catalogs/:id`                          | Soft delete; versions and PDFs stay                              | FR-CAT-07, BR-11    |
| `POST /catalogs/:id/duplicate`                  | Copy of settings and items, no versions                          | FR-CAT-07           |
| `POST /catalogs/:id/items`                      | Add a published project, or a unit (its project comes with it)   | FR-CAT-01, FR-PRJ-08, FR-UNT-04 |
| `PATCH /catalogs/:id/items/:itemId`             | Plan shown (project item), note, client or internal              | FR-CAT-02           |
| `DELETE /catalogs/:id/items/:itemId`            | Remove; a project takes its units                                | FR-CAT-02           |
| `PUT /catalogs/:id/items/order`                 | New order of one level                                           | FR-CAT-02           |
| `POST /catalogs/:id/generate`                   | 202: freeze the snapshot, queue the PDF                          | FR-CAT-04 to 06     |
| `GET /catalogs/:id/versions/:versionNo`         | Status, progress, error code, signed download link when ready    | FR-CAT-05           |
| `POST /catalogs/:id/versions/:versionNo/retry`  | 202: the same version again from the same snapshot               | FR-CAT-05           |

Error codes of this area: `ALREADY_IN_CATALOG`, `ORDER_OUT_OF_DATE`, `GENERATION_IN_PROGRESS`,
`CATALOG_EMPTY`, `VERSION_NOT_RETRYABLE`, and `CURRENCY_NOT_ENABLED`, `SERVICE_UNAVAILABLE`,
`NOT_FOUND`, `VALIDATION_FAILED`.

## What it calls in other areas

Only through their public `services/<area>/index.ts`:

| Area      | Service               | Method                                                                     | Why                                             |
| --------- | --------------------- | -------------------------------------------------------------------------- | ----------------------------------------------- |
| `content` | `ProjectReadModel`    | `findPublished`, `findPublishedUnit`, `listPublishedMedia`, `listPublishedPlans` | Published projects only (BR-08), licensed media (BR-14) |
| `content` | `ProjectReadModel`    | `projectNames`, `unitNumbers`                                              | Labels of items whose project is no longer published |
| `admin`   | `ReferenceDataReader` | `findByIds`                                                                | Names of types, layouts, amenities              |
| `admin`   | `RatesReader`         | `latest`, `isEnabledCurrency`                                              | The rate frozen in a version (FR-ADM-05)         |
| `admin`   | `byListOrder`         |                                                                            | The order of amenities and their categories     |
| `agency`  | `AgencyService`       | `getBranding`                                                              | The branding frozen in a version                |
| `auth`    | `UserDirectory`       | `catalogProfile`                                                           | The broker's details and preferences            |

It listens to no event: an item is marked orphaned when the catalog is read (Phase 7 plan, Q1).

## One request through the files

A broker generates a PDF: `POST /api/v1/catalogs/:id/generate`.

1. The global guards in `middleware/guards.ts` check the session, the CSRF token and the role.
2. `controllers/catalog/catalog.controller.ts` validates the id.
3. `services/catalog/catalog.service.ts` reads the catalog, its items and every published project and
   unit in one read snapshot (`DatabaseService.withSnapshot`), with the latest rate of the catalog's
   currency; then the agency's branding and the broker's profile.
4. In a second transaction it locks the catalog row, refuses when another version is running
   (`policies/catalog/version.policy.ts`), takes the next version number and builds the snapshot with
   `policies/catalog/snapshot.policy.ts`.
5. `repositories/catalog/catalog.repository.ts` stores the version as `queued`, with the rate it used.
6. After the commit, `support/queue/catalog-pdf.queue.ts` adds the job (`jobId` = version id and its
   attempts); if Redis refuses, the version is failed with `QUEUE_UNAVAILABLE` and the answer is 503.

## The PDF worker (apps/pdf-worker)

A separate process of the same codebase that takes the `catalog-pdf` jobs (P7.2):

| Folder                       | Files                                     | Role                                                  |
| ---------------------------- | ----------------------------------------- | ----------------------------------------------------- |
| `src/jobs/`                  | `catalog-pdf.processor.ts`                | The job: claim, render, store, ready; retries and codes |
| `src/database/`              | `catalog-versions.table.ts`, `versions.repository.ts` | Its view of `catalog_versions` and the status changes |
| `src/render/`                | `templates.ts`, `format.ts`               | The HTML from the snapshot only; numbers, amounts, dates |
|                              | `renderer.ts`, `page-server.ts`, `assets.ts` | Chromium (Playwright), the local page server, fonts and MapLibre |
| `src/storage/`               | `pdf-files.ts`                            | `catalog-pdfs/<versionId>/<runUuid>.pdf`, written atomically; a run removes only its own |

Its tests: `test/templates.test.ts`, `format.test.ts`, `processor.test.ts`, `storage.test.ts` (no
browser), `render.e2e.test.ts` (real Chromium, a local map style), `worker.e2e.test.ts` (PostGIS with the
API's migrations, Redis, Chromium), and `nfr-04.timing.ts` (`pnpm --filter @reih/pdf-worker time:ten`).
`apps/e2e/tests/catalog-pdf.spec.ts` runs the API and the worker together on the local stack.

## The screens (broker-web, P7.3)

Routes: `/catalogs` (library, reference 09) and `/catalogs/[id]` (builder, reference 10), in
`apps/broker-web/src/app/[locale]/catalogs/`. The views are in `packages/ui/src/views/catalog/`:

| File                    | What it shows                                                                    |
| ----------------------- | -------------------------------------------------------------------------------- |
| `add-to-catalog.tsx`    | "Add to catalog" with its dialog and the polite message after an add (reference 08) |
| `catalog-library.tsx`   | search, table, Generate / Generate again, Download, the More actions dialog       |
| `catalog-dialogs.tsx`   | new catalog, rename, duplicate, delete (soft delete: the PDFs stay, unreachable)  |
| `catalog-builder.tsx`   | title row, items by project, settings and versions; reorder and notices           |
| `catalog-items.tsx`     | one project and its units: drag handle, up and down buttons, plan, notes          |
| `catalog-settings.tsx`  | language, currency and the five sections of the PDF (FR-CAT-03)        |
| `catalog-versions.tsx`  | Generate, the versions with progress, Retry and Download (FR-CAT-05, FR-CAT-06)   |
| `parts.tsx`             | the roles, the `<user>` rich-text tag, the status badge                           |

Pure screen logic is in `packages/ui/src/view-models/` (`catalog-order-model.ts`,
`catalog-versions-model.ts`, `catalog-library-model.ts`, `add-to-catalog-model.ts`), and every API call
in `packages/ui/src/hooks/use-catalogs.ts`. A running version is read every 2 s and no more once it is
ready or failed, or once the builder is closed; the library reads its page every 2 s while a row runs.

## Tests

- `tests/unit/catalog/item.policy.test.ts`, `snapshot.policy.test.ts`, `version.policy.test.ts`: the
  rules, without a database.
- `tests/feature/catalog/catalog.e2e.test.ts`: every endpoint with its roles and BR-12, items, settings,
  library, orphans, generation, retry, download and the frozen snapshot (FR-CAT-06).
- `tests/feature/catalog/catalog-foreign-keys.e2e.test.ts`: the rules of migration 0004.
- `packages/contracts/src/catalog.test.ts`: the request schemas and the snapshot's version.
- `packages/ui/src/view-models/*catalog*.test.ts` and `packages/ui/src/views/catalog/*.test.tsx`: the
  screen logic, and each view rendered to HTML in English and Arabic (`react-dom/server`, no new
  dependency).
- `apps/e2e/tests/catalog-builder.spec.ts` and `catalog-library.spec.ts`: the broker flow and the
  acceptance criteria through the screens; `apps/e2e/screens/keyboard.spec.ts` walks the library and
  the builder by keyboard (NFR-14), and `capture.spec.ts` takes them for comparison with 08 to 10.
