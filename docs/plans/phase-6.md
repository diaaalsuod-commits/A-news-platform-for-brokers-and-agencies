# Phase 6 — project card (P6.1), contact reveal (P6.2) and project panel (P6.3)

Approved by the project owner on 2026-12-13 with the recommended answers to all 17 questions, the
answer details and the additions A to E recorded below. P6.0 to P6.2b run in one session and stop
after P6.2b with a report; P6.3 starts in a fresh session from this file. Nothing is ticked in
docs/progress.md during the work; the report gives a verdict per ID.

Sources read: CLAUDE.md; docs/srs.md 3.1 (Project panel, Units list and unit card), 4.5 (FR-PRJ-01
to 09), 4.6 (FR-UNT-01 to 04), 4.7 (FR-CNT-01, 03), 4.10 (FR-LOC-01 to 03), 6 (NFR-03, NFR-08,
NFR-14), 7 (BR-03, BR-04, BR-06, BR-07, BR-10, BR-14); REIH_Build_Plan P6.1 to P6.3 and the Phase 6
done criteria; the UC-02.8 activity and sequence diagrams (UC-02.4 to UC-02.7 are not drawn);
docs/design/class_4_services.svg (ContactController, RevealContactService, RevealPolicy,
ContactRevealRepository, SalesContactReader, SettingsReader); docs/decisions.md (ProjectReadModel,
SalesContactReader, the on_request display rule, isStale, signed URLs and the deferred download
endpoint, the Phase 5 entries including "converted price waits for Phase 6"); docs/plans/phase-5.md;
docs/design/ui/05-map.html, 06-project-panel-tabs.html, 06b-phone.html, 07-units.html and README.md.

## Findings that shape the plan

- project-query and contact are empty stubs; contact_reveals is already in contact.schema.ts. ESLint
  boundaries let both modules import content, admin and agency (identity imports nothing).
- ProjectReadModel has findPublished and listPublishedMedia (licensed only, with fileKey);
  SalesContactReader has listForProject (no number selected) and findForProject (numbers, for the
  reveal only); isStale is exported by content.
- Layouts, property types, unit levels, furnishing, tags, amenities and their categories are admin's
  tables. content never joins them; their names, sort order and bedrooms come from admin's
  ReferenceDataReader.findByIds.
- SignedUrls (HMAC-SHA256, 10 minutes) and downloadHeaders exist in shared/files; the public
  download endpoint was deferred on 2026-11-07 "to the first module that needs it", as the second
  @Public() exception. FileStorage.openDownload has no Range support.
- RequestUser carries no display preference; the web has me.preferences.currency and areaUnit.
- units.internal_area_sqm is NOT NULL, total_area_sqm optional. Floor plans are PDF only
  (MEDIA_MIME_TYPES). An on_request unit never shows a price (decision of 2026-11-14).
- media_files has no index on project_id or unit_id (open item of 2026-11-14).

## P6.0 — start of the phase

- P6.0a (done, 18b6827): e2e "FR-MAP-04 dragging the live map loads the projects of the new view,
  with no reload", test only.
- P6.0b: this file.

## P6.1 — project-query backend (owns no tables)

### Reads in content (all SQL in content/infrastructure, published projects only, no contact column)

- findPublished gains the developer's logo key.
- unitSummary(projectId): total and available counts, the property type ids of all units, the price
  range and the price-per-m² range of available priced units, and per layout: total, available and
  the lowest available price. One statement.
- listPublishedUnits({ projectId, status, layoutId, sort, order, layoutOrder, page, pageSize }):
  sort floor (floor_sort_key), price, size (internal area) or layout (the ordered layout ids
  project-query passes, compared with array_position); empty values last in both directions; ties by
  unit number, then id; one statement plus one count.
- findPublishedUnit(projectId, unitId): the unit, its tag ids, its licensed floor plan.
- listPublishedPlans(projectId): the default plan first, then by creation, with milestones.
- Addition A, on_request everywhere: an on_request unit has NO price wherever it appears, whatever is
  stored: unit card, list item, price and price-per-area ranges, a group's lowest price, and the units
  list sort by price (it sorts with the units without a price, last in both directions). Its price per
  area is null too. The SQL reads the price as `CASE WHEN status = 'on_request' THEN NULL ELSE
  price_aed END`.

### Endpoints (@Roles('broker', 'agency_admin') on the controller class; contracts in packages/contracts/src/project-card.ts)

| Endpoint | Returns |
|---|---|
| GET /projects/:id?currency&areaUnit | header (names by Accept-Language with the pickName fallback, developer, community, stage, isPreliminary, launch date), freshness (last verified UAE day, source, isStale, threshold), Information (handover, ownership and lease term, property types, price and price-per-area ranges, available and total units, service charge), gallery (licensed images, signed), unit groups, amenities by category, payment plans, documents and videos (signed), seller (developer name and signed logo; active assigned contacts: id, name, title, languages, never a number) |
| GET /projects/:id/units?status&layoutId&sort&order&page&pageSize&currency&areaUnit | the paged list { items, total, page, pageSize } |
| GET /projects/:id/units/:unitId?currency&areaUnit | the unit card fields of FR-UNT-02, plus bathrooms, furnishing, unit level, total area |

A draft, archived or unknown project answers 404 NOT_FOUND, and so does a unit of another project.
Addition D: every statement of GET /projects/:id runs in one read-only REPEATABLE READ transaction,
so a concurrent unpublish cannot give a half card; a statement budget test shows the same number of
statements for 5 and for 500 units.

### Money and areas (answer 1, answer 4; pure project-query/domain/display.ts, decimal.js)

- currency and areaUnit come as query parameters from the web's /me preferences. A disabled currency
  or one with no rate gives AED only, with no error (decision of 2026-11-08); a malformed currency or
  areaUnit gives 400 VALIDATION_FAILED.
- A price is `{ aed, converted: { currency, amount } | null }`; aed is required by the schema, so a
  converted amount never travels alone (BR-03). The response carries `rate: { currency, aedPerUnit,
  effectiveDate } | null` from RatesReader.latest (FR-LOC-01).
- Areas in the requested unit: m² with 2 decimals, ft² whole (100 m² → 1,076 ft², FR-LOC-02, BR-04).
  Size and price per area use the internal area (NOT NULL, as the Phase 5 size filter); the total area
  is shown when known.
- Price per area = price ÷ area in the requested unit, computed exactly and rounded once at the end;
  converted with the same rate. Service charge is stored in AED per m²; per ft² = ÷ 10.7639.

### Other rules

- FR-PRJ-03 and BR-07: isStale(lastVerifiedAt, settings.stale_threshold_days, now) with the threshold
  read fresh through SettingsReader, so a change applies at once (FR-ADM-06).
- FR-PRJ-04: amenities linked to the project, grouped by category, both by sort order; a deactivated
  amenity still linked is shown (answer 11).
- FR-PRJ-02: property types of all the project's units (answer 12).
- FR-PRJ-09 and BR-06: isPreliminary = stage is upcoming, with the expected launch date.
- Units list: the API's default status is all; the full list screen opens on Available (answer 13).

### Files (P6.1b; answer 2 and addition C)

- GET /api/v1/files/*key?expires&signature, @Public() (decision of 2026-11-07): the signature,
  checked in constant time, covers the key and the expiry; a bad or expired link answers 403. The key
  must match the stored key pattern (prefix/uuid.ext) and the resolved path must stay inside
  FILES_DIR: any "..", absolute path, backslash or encoded variant answers 404 or 400 before the disk
  is touched. download=1 changes only Content-Disposition (attachment instead of inline).
- downloadHeaders (type, nosniff, CSP for SVG), Cache-Control: private with a max-age no longer than
  the time left, and Range requests (206 with Content-Range, 416 when out of range).
- The expiry is rounded up to a fixed boundary (the next 5 minutes, at least 5 minutes ahead), so
  repeated card opens reuse the same URLs and the browser cache works.
- The signature value is redacted from logged URLs.
- Recorded in decisions.md: a link keeps working for up to 10 minutes after an unpublish or a lost
  licence (answer 2); full-size gallery images (no thumbnails), a known limit to review in P8
  (answer 16).

### NFR-03 (P6.1d; answer 14)

perf/project-card.js (k6 through Docker, the pinned grafana/k6 image of P5.1c) on reih_load, through
Caddy, on the 50 projects with exactly 500 units: "opening a card" is GET /projects/:id; units pages
(each sort) and unit cards are measured separately; 1 and 10 virtual users. Record p95, payload sizes
and EXPLAIN ANALYZE; a migration 0004 (media_files indexes) only with evidence. Addition C: through
Caddy, a video Range request answers 206 with the right Content-Range, and images, PDFs and videos
are not re-encoded by Caddy's encode; recorded. NFR-03 is not ticked until P8.2.

## P6.2 — contact module (owns contact_reveals)

- POST /contacts/:id/reveal { projectId } for Brokers and Agency Admins. The body is strict (an
  agencyId is refused; the agency comes from the session); CSRF as on every POST.
- RevealContactService: SalesContactReader.findForProject and AgencyService.isActive, then the pure
  RevealPolicy; then ContactRevealRepository.add (user, agency, contact, project, time); only then are
  the numbers returned. A failed insert answers 500 and returns no number.
- RevealPolicy (domain/): an ordered list of pure rules, agency active first, then contact available
  (the UC-02.8 order). FR-CNT-02 (Should, Phase 9) adds a third rule, the daily limit with
  countTodayUae and SettingsReader.dailyRevealLimit.
- 200 { contactId, projectId, fullName, title, languages, phone, whatsapp, email, revealedAt } with
  Cache-Control: no-store.
- Refusals (answer 5): 403 AGENCY_SUSPENDED (existing code) and 403 CONTACT_NOT_AVAILABLE (new, with
  Arabic and English messages) for an inactive or unassigned contact, a contact of another project,
  an unpublished or unknown project; a refusal logs nothing.
- Rate limit (NFR-08): 20 per user per 15 minutes, fixed window, whenRedisDown 'reject' (503), in
  contact/domain/rate-limits.ts.
- P6.2b, the FR-CNT-01 guard test: a project with an active assigned contact, an inactive one and a
  contact of another project, each with unique phone, WhatsApp and email values; every project-query
  endpoint (each sort, status, currency and unit) and every explore endpoint (including /search for
  the contact's name) is called, and no body contains a number (also without its +), an email (case
  ignored) or a phone, whatsapp or email key. The test lists the application's routes and fails on a
  broker-reachable GET it does not call. Positive control: the reveal answer contains the values.

## P6.3 — project panel in broker-web (fresh session)

- Replaces the P5.2 placeholder. A side panel floating over the map at the inline end on large
  screens (approved in P5.2), full screen below 48rem; closing returns to the same view and gives the
  focus back to the pin (FR-PRJ-01). A pin click (FR-MAP-02) and a search pick (FR-FLT-01) open it.
- Phone (answer 8): the P5.2 bottom card stays, with "Open" to the full-screen card (06b).
- Header: gallery (licensed images, Previous / Next, "1 / N", title as alt text, no autoplay), name,
  developer · community, stage badge, Verified or the amber "Stale data" badge, Preliminary with the
  launch date for upcoming projects, description with Show more / Show less.
- Tabs (role=tablist, arrow keys in the reading direction, Home, End): Information; Units (layout
  groups with available count and lowest price; a group expands to its available units; a row opens
  the unit card); Amenities (category groups that expand and collapse); Payment plans (default first,
  a switch, milestone table, 100% total); Documents & videos (View in a new tab, video in a dialog,
  Download); Seller (Reveal number → the number with Call tel:, WhatsApp wa.me from the whatsapp field
  only, hidden when none is recorded (answer 6), Copy with a status line; the email as mailto:; "Each
  reveal is logged."; a refusal as an alert). Revealed numbers stay in component state only.
- Full units list (answer 7): route /[locale]/projects/[id]/units (reference 07), status and sort
  selects, server paging (DataTable server mode), the unit card beside the list (a dialog on a phone),
  the seller beside it; Back to map restores the view and the open panel from the existing validated
  sessionStorage state, which also keeps the open project and its tab across a language switch.
- Unit card: every FR-UNT-02 field; "Price on request" for on_request; the project's first image with
  a "Floor plan (PDF)" button when one is linked (answer 10); Contact opens the Seller reveal; Add to
  catalog aria-disabled with one new approved message until Phase 7 (answer 9); no price history
  (Should).
- Addition E (BR-06): the full units list header and the unit card show Preliminary with the launch
  date for an upcoming project.
- Every query has loading, empty and error-with-Retry states; a project unpublished meanwhile shows
  that it is no longer available. Query keys include locale, currency and area unit.

### P6.3 as approved and built (2026-12-13 and 2026-12-14)

The owner approved the detailed P6.3 plan with these points:

- The stale-threshold test (FR-PRJ-03, FR-ADM-06) and the new-rate test (FR-ADM-05) change values
  other tests read. They run serially and put the old values back in finally and afterAll.
- Every row of a units list shows the converted price with the AED price beside it (BR-03); only the
  rate and its date move above the rows.
- Thousands separators with the en-AE and ar-AE formats, Latin digits, left to right in Arabic text.
- The full units list is one flat table (FR-UNT-03), recorded under "Built differently" in
  docs/design/ui/README.md.
- The phone's Back button is an open item for P8.3 (docs/decisions.md).
- The test video is made by the test itself (BR-14, D-02): the browser records an MP4 of a drawing.
- With the approval of P6.3a: the service charge shows exactly the unit of the data (AED per m², no
  period); the upcoming pin has an e2e assertion that it is a diamond (FR-MAP-02); no tab shows the
  temporary text after P6.3d, checked in e2e; leftover test data is one cleanup in P8.

Tests: apps/e2e/tests/project-card.spec.ts (panel, header, Information, phone),
apps/e2e/tests/project-flow.spec.ts (the other tabs, units, reveal, files, rates, thresholds),
apps/e2e/screens/keyboard.spec.ts (NFR-14) and apps/e2e/screens/project-card.spec.ts (pictures beside
references 05, 06, 06b and 07).

## Tests (named with IDs)

API: roles on every endpoint (broker and agency_admin 200; data_operator and platform_admin 403; no
session 401); two agencies get the same card. FR-PRJ-01 (404 for draft, archived, unknown); FR-PRJ-02
(available units only, on_request excluded); FR-PRJ-03 with FR-ADM-06 (20 days stale, 14 not, a changed
threshold applies at once); FR-PRJ-04; FR-PRJ-05; FR-PRJ-06 with BR-14 (an unlicensed row inserted
directly is not listed; tampered and expired links 403; Range); FR-PRJ-07; FR-PRJ-09 with BR-06;
FR-UNT-01 to FR-UNT-03 (floor order B2, B1, G, M, 1, 2, 10; each sort; status filter); addition A (a
stored price on an on_request unit never appears in any response and never changes the sort order);
FR-LOC-01 (USD at the latest rate with its date; disabled currency gives AED only), FR-ADM-05 (a new
rate applies to the card at once), FR-LOC-02, FR-LOC-03, BR-03, BR-04, BR-08; FR-DAT-02 (an inactive
sales contact never appears in the Seller data); addition C (path traversal, the 5-minute boundary,
download=1). Contact: FR-CNT-01 (log row, numbers), BR-10 (agency status changed in the database with
the session open → 403; every contact refusal), NFR-08 (429, 503 with Redis down, no number in the
log), the guard test. Domain unit tests without a database: RevealPolicy, display.ts.

e2e in P6.3 (apps/e2e/tests/project-card.spec.ts, its own published project): FR-PRJ-01 to 07 and 09,
FR-UNT-01 to 04, FR-CNT-01 and 03 (no number in the DOM or in any response before the reveal; tel:,
wa.me and the clipboard after it), FR-FLT-01 (search opens the card), FR-DAT-02 (an inactive contact
is not in the Seller tab), FR-ADM-05 (a Platform Admin enters a rate through the API; the broker's
card shows the new amount and date), FR-ADM-06 (a changed threshold changes the badge), NFR-07 phone,
NFR-12 Retry, en and ar with no missing message; the keyboard review gains a project panel step.

## Commits

P6.0a the FR-MAP-04 test (done); P6.0b this file; P6.1a contracts, content read methods and
repository tests; P6.1b the files endpoint; P6.1c project-query and its API tests; P6.1d perf,
measurements and decisions (0004 only with evidence); P6.2a contact, RevealPolicy, rate limit and
tests; P6.2b the guard test. **Stop after P6.2b with the report.** P6.3a panel, header and
Information; P6.3b Units, unit card and full list; P6.3c Amenities, plans, Documents; P6.3d Seller and
reveal; P6.3e phone and keyboard; P6.3f e2e and docs.

Rules: one pnpm/turbo command at a time, never during a Playwright run; no edits under apps/ or
packages/ while a full run is active; empty dist/*.js check after each e2e run; the owner's gitlab
container must be stopped before any test run (if it runs, tell the owner instead); side fixes in their
own commits; reih_load only through a per-process DATABASE_URL; no writes to the owner's development
database; ask before any reset, rebase or history rewrite; nothing ticked; no push.

## Decisions to record (docs/decisions.md)

The card's currency and area unit parameters (answer 1); signed links and their 10-minute window
(answer 2); the 5-minute expiry boundary; the internal area for size and price per area (answer 4);
CONTACT_NOT_AVAILABLE and the reveal rate limit (answer 5); on_request everywhere (addition A); the
REPEATABLE READ card (addition D); full-size gallery images (answer 16); the measurements.
