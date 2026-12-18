# Phase 7 — catalogs and PDF generation

Approved by the project owner on 2026-12-15, with the recommended answer to every open question
(Q1–Q17 below) and four additions (A1–A4). Source of truth: docs/srs.md 4.8 (FR-CAT-01 to
FR-CAT-07), FR-PRJ-08, FR-PRJ-09, FR-UNT-04, FR-ADM-05, BR-06, BR-11, BR-12, NFR-04, NFR-06, SRS
3.1 to 3.3, the UC-03.5 activity and sequence diagrams, and the build plan prompts P7.1 to P7.3
(REIH_Build_Plan.pdf, pages 27 to 29, kept outside the repository).

## Findings that shape the plan

- The Arabic PDF spike (P0.4 spike A and the 10-project catalog run) was never recorded in
  docs/decisions.md; its numbers were only in spikes/out/results-a-*.json and
  results-catalog-*.json. P7.0a records them.
- catalog_items.unit_id and payment_plan_id are still ON DELETE CASCADE (models/catalog and
  schema.sql), the MUST of 2026-11-14 (Q8 of P4.3).
- The schema has no orphan column for catalog items.
- CatalogPdfQueue (attempts 3, exponential backoff from 5 s) exists in support/queue with the job
  { catalogVersionId }; nothing adds jobs yet. apps/pdf-worker only pings Redis.
- The adopted class diagram (class_4_services.svg) and the UC-03.5 sequence diagram have the worker
  set the status itself (setStatus, markReady, markFailed through a CatalogVersionRepository).
- ProjectReadModel, AgencyService.getBranding and RatesReader.latest give what a snapshot needs; the
  broker profile (full name, job title, mobile, WhatsApp, email, BRN, photo) has no reader in auth.
- docs/progress.md marks FR-ACC-05 and FR-AGY-01 "catalog check pending".

## P7.0 — start of the phase

- P7.0a: this file; the PDF spike numbers in docs/decisions.md.

## P7.1 — catalog backend (catalog; small reads in auth)

Migration 0004 (decided MUST of 2026-11-14): catalog_items.payment_plan_id ON DELETE SET NULL (the
item stays and the PDF falls back to the project's default plan), catalog_items.unit_id ON DELETE
RESTRICT, in the Drizzle model and schema.sql; project_id stays CASCADE. Before it is written, say
whether units are ever hard-deleted today (A2).

Endpoints, @Roles('broker', 'agency_admin'), contracts in packages/contracts/src/catalog.ts. Every
query filters on owner_id = the user and deleted_at IS NULL; anything else is 404
CATALOG_NOT_FOUND (BR-12).

- POST /catalogs (settings start from the broker's preferences, Q15); GET /catalogs?q&page&pageSize
  (library with project and unit counts and the last version); GET /catalogs/:id (settings, items
  grouped by project with an orphaned flag, versions); PATCH /catalogs/:id (title, client name,
  settings; the currency must be enabled); DELETE /catalogs/:id (soft delete);
  POST /catalogs/:id/duplicate (settings and items, not versions).
- POST /catalogs/:id/items { projectId, unitId? } (a unit adds its project item when missing; a
  duplicate is 409 ALREADY_IN_CATALOG, Q9); PATCH /catalogs/:id/items/:itemId (plan on a project
  item only, note and its visibility); DELETE /catalogs/:id/items/:itemId (a project item takes its
  units with it); PUT /catalogs/:id/items/order { projectItemId | null, itemIds } (exactly that
  level's items, else 409).
- POST /catalogs/:id/generate (202); GET /catalogs/:id/versions/:no (status, progress, errorCode,
  generatedAt, a signed downloadUrl when ready); POST /catalogs/:id/versions/:no/retry.

Generate: lock the catalog row; refuse while another version is queued or generating (409
GENERATION_IN_PROGRESS, Q5) and an empty catalog (400 CATALOG_EMPTY, UC-03.5 precondition); build
the snapshot in one REPEATABLE READ read, leaving out projects that are no longer published;
insert the version (version_no + 1, queued, exchange_rate_id, aed_per_unit_used); commit; enqueue.
If Redis refuses, the version becomes failed with QUEUE_UNAVAILABLE and the API answers 503.

Orphans (Q1): worked out when a catalog is read (no column, no listener): an item whose project is
not published is marked orphaned and left out of new versions.

Retry (Q4): the same version with the same snapshot, a new job. Allowed when failed, or when a
queued or generating version has had no update for 10 minutes (Q7).

Snapshot (Q3): a zod schema in packages/contracts with schemaVersion 1. It holds only what the PDF
prints: internal notes and hidden sections never enter it. Text is resolved to the catalog's
language with fallback (FR-LOC-03). All money and area math is done in the API (decimal strings);
the worker only formats. An on_request unit never has a price. preliminary = stage upcoming
(BR-06). Up to three licensed images per project; floor plans (PDF files) are not printed (Q11).
fileKeys lists every stored file it uses.

## P7.2 — apps/pdf-worker

Runtime dependencies from the stack (Q12): bullmq, playwright (same version as @playwright/test),
pg, drizzle-orm, maplibre-gl, @reih/contracts, @reih/i18n; pdfjs-dist as a dev dependency for the
PDF text checks. Environment: DATABASE_URL, FILES_DIR, optional MAP_STYLE_URL.

The worker writes catalog_versions directly, as the diagrams show (Q2), through a table definition
of its own that a test checks against the API's migrations. Concurrency 1, one Chromium per
process, one context per job. Claim (queued or generating -> generating, attempts + 1), parse the
snapshot (invalid -> failed SNAPSHOT_INVALID, no retry), render from the snapshot only (pure
templates, escaped text, dir rtl for Arabic with <bdi dir="ltr"> around Latin tokens, embedded IBM
Plex fonts from @reih/ui, Q13; images read from FILES_DIR; every other request blocked except map
tiles), draw each map with preserveDrawingBuffer and the spike's blank check, print A4, write the
file atomically to catalog-pdfs/<versionId>.pdf, set ready. Errors become codes (MAP_UNAVAILABLE,
FILE_MISSING, RENDER_TIMEOUT, RENDER_FAILED); before the last attempt the version goes back to
queued, after it to failed; error_message holds the code only, and the log never holds snapshot
content. Map failure fails the attempt (Q6); a pre-rendered map image per location is a P8 open
item (A1).

NFR-04: time a 10-project catalog locally (three cold runs, median and worst). If the median is
above 40 s, propose the fix in the report (A1). The target-server timing is P8.2.

## Files and cleanup (Q8)

A PDF is never removed while its version exists (BR-11); a soft-deleted catalog keeps its rows and
PDFs. Rule for logos, profile photos and media (open items of 2026-11-08 and 2026-11-14): a stored
file is unused when no row points at it and no version in queued, generating or failed has it in
snapshot.fileKeys (a ready PDF already holds its images). The sweep command and any retention are
P8.

## P7.3 — broker-web (fresh session)

Add to catalog from the project card, the unit card and the full units list (catalog picker, new
catalog, counter); builder with native drag and drop plus up and down buttons (Q14), plan, notes,
orphans, settings; generate with polling every 2 s, retry, download; library. Playwright: search ->
open a project -> add two units -> generate an Arabic catalog -> download it.

## Tests (named with IDs)

P7.1: FR-CAT-01 to FR-CAT-07, FR-PRJ-08, FR-UNT-04, FR-ADM-05 (the version records its rate; a newer
rate leaves it unchanged), BR-06, BR-11, BR-12, the 0004 foreign keys, and for every endpoint an
allowed role, a 403 role and another user (same and other agency). P7.2: FR-CAT-04 (RTL Arabic,
LTR English), FR-CAT-03 (hidden sections absent from the PDF), FR-CAT-02 (internal note never
printed), BR-06 and FR-PRJ-09 (Preliminary with the launch date), FR-CAT-05 (status flow, failed
after three attempts, stale job ignored), NFR-06 formats, FR-CAT-06 (API: the stored snapshot does
not change; worker: a retry renders the frozen snapshot; e2e: version 1's PDF is byte-identical
after a price change and version 2 has the new price).

## Commits

P7.0a this file and the spike record; P7.1a migration 0004; P7.1b contracts, catalogs and items;
P7.1c settings and library; P7.1d auth catalogProfile; P7.1e generate, snapshot, versions, retry,
download, orphans; P7.1f docs; P7.2a worker dependencies, environment, version repository and job
flow; P7.2b templates and PDF texts; P7.2c Playwright renderer and PDF tests; P7.2d e2e spec,
NFR-04 timing and decisions. **Stop after P7.2d with the report.** P7.3 in a fresh session.

Rules: docker ps for the owner's gitlab before every test run; one pnpm/turbo command at a time;
check for empty dist/*.js after e2e; side fixes in their own commits; ask before any history
rewrite; nothing ticked; no push. Report every new runtime dependency with its exact version and
reason, and every new minimumReleaseAgeExclude entry (A4).

## Expected ticks (by the owner)

After P7.3: FR-CAT-01 to FR-CAT-07, FR-PRJ-08, FR-UNT-04, FR-PRJ-09 and FR-ADM-05; verdicts also for
FR-ACC-05 and FR-AGY-01 (Q16). Not ticked: NFR-04 (P8.2), NFR-06 and NFR-14 (partly covered).

## Phase 7 done (2026-12-18)

Closed by the project owner on 2026-12-18. The last code commit is 33642a4 (P7.3f fix), where every
final check ran, one at a time: turbo lint and typecheck with --force (10 of 10 tasks each, none from
cache) and Prettier; pnpm test 1,905 tests in 141 files (API 1,503, UI 297, PDF worker 52, contracts
48, i18n 5), none failed or skipped; the full pnpm e2e 92/92 (0 failed, 0 flaky, 0 skipped, 9.7 min);
no empty .js or .d.ts in any dist. The docs commit that closes the phase follows it.

Ticked in Phase 7 (owner decisions of 2026-12-17 and 2026-12-18): FR-CAT-01 to FR-CAT-07, FR-PRJ-08,
FR-PRJ-09, FR-UNT-04, FR-ADM-05, FR-ACC-05 and FR-AGY-01, each proved through the screens
(apps/e2e/tests/catalog-builder.spec.ts, catalog-library.spec.ts, catalog-branding.spec.ts). Total
64/95; all 64 Must FRs are done. Not ticked: NFR-04 (target-server timing in P8.2), NFR-06 and NFR-14
(partly covered), and the Should items FR-CAT-08 and FR-CAT-09 (Phase 9).

Moved to P8 (the ordered list at the top of docs/decisions.md):

- The cleanup of the leftover "E2E" test data (it caused a real e2e failure on 2026-12-17).
- Why Playwright did not reuse a healthy hand-started pnpm dev, and how a turbo cache entry held an
  empty packages/contracts/dist/index.d.ts; until then, the owner's rule on Playwright and --force.
- The readiness wait of the e2e log-in helpers.
- The downloaded PDF's file name ("<title> v<N>.pdf", RFC 5987 filename*).
- A pre-rendered map image per project location.
- The unused-file sweep and any retention for deleted catalogs.
- P8.2: NFR-01 to NFR-04 on the target server, and the media_files and payment_plans indexes.
- P8.3: the date formats of screens and PDFs together (NFR-06), the phone Back button, price pills
  against clusters, full-size gallery images.
- Watch item: the Windows Vitest worker crash (exit 3221226505), seen again on 2026-12-18.
