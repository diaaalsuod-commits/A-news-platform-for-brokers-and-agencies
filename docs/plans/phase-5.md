# Phase 5 — explore backend (P5.1) and map explorer (P5.2)

Approved by the project owner on 2026-12-06, with the answers and changes recorded below. P5.1 is
done first and stops at the end of P5.1c with a report; P5.2 starts in a fresh session from this
file. Nothing is ticked in docs/progress.md; each part ends with a verdict per ID.

Sources read: CLAUDE.md; docs/srs.md 3.1–3.3, 4.3 (FR-MAP-01 to 04), 4.4 (FR-FLT-01 to 07,
FR-FLT-09), 4.10, 6 (NFR-01, NFR-02, NFR-07, NFR-12, NFR-17), 7 (BR-03, BR-05, BR-06, BR-08,
BR-09); REIH_Build_Plan P5.1 and P5.2; docs/design/class_4_services.svg (ExploreController,
ExploreService); docs/decisions.md (P0.4 spikes, the MapLibre worker fix of 2026-12-05 and its open
item, the open item "Phase 5: deactivated areas in filters"); docs/plans/design-phase.md; the
reference screens docs/design/ui/05-map.html, 05-map-ar.html, 05b-map-search-and-filter.html,
05c-map-states.html, 06b-phone.html and the "Not yet built" section of docs/design/ui/README.md.

## Findings that shape the plan

- explore and project-query are empty stubs. explore may import content (ProjectReadModel) and
  admin (RatesReader, ReferenceDataReader); ESLint boundaries allow both edges.
- ProjectReadModel has findPublished and listPublishedMedia only. All new SQL goes into
  content/infrastructure/project-read.repository.ts (CLAUDE.md rule 2).
- Indexes already in 0001: projects_location_gix (GiST on geography), projects_published_idx,
  units_filter_idx (project_id, status, price_aed, layout_id, property_type_id), and trigram GIN
  indexes on (name_en || ' ' || name_ar) for projects, developers and areas.
- The P0.4 map spike results were only in spikes/out/results-b-*.json; P5.0 adds the summary to
  docs/decisions.md.
- No response compression: neither the Caddyfile nor the API encodes gzip or zstd.
- k6 is not installed; it runs through Docker (answer 7).
- TanStack Query is already installed: `@tanstack/react-query` ^5.106.1 in the pnpm catalog, used
  by packages/ui (hooks.tsx, health-panel.tsx) and broker-web. Change A needs no new dependency.
- The web API client sends the page language as Accept-Language (packages/ui/src/api/client.ts,
  `language: () => document.documentElement.lang || locale` in hooks.tsx). The map queries of P5.2
  must put the locale in their query key so a language switch refetches (change E).
- The broker home page (packages/ui/src/screens/home.tsx) shows a welcome line, "signed in as"
  (email and role) and the HealthPanel (API, database and Redis status from GET /health). The
  HealthPanel is on no other screen of broker-web: the owner decides where it goes before the home
  is replaced by the map (answer 6).

## P5.1 — backend

### Module

explore owns no tables. `ExploreController` (api/), `ExploreService` (application/), pure rules in
domain/ (bbox, handover range, price and area conversion, location resolution). Every query is a
ProjectReadModel method implemented in content: findInBounds, countInBounds, suggest,
listFilterAreas, listFilterDevelopers, and the ids of layouts and property types used by available
units of published projects.

### Endpoints (all `@Roles('broker', 'agency_admin')`, contracts in packages/contracts/src/explore.ts)

| Endpoint | Returns | IDs |
|---|---|---|
| `GET /map/projects?bbox=minLng,minLat,maxLng,maxLat&<filters>` | GeoJSON FeatureCollection + `total`; feature properties `id`, `name` (Accept-Language, pickName fallback), `stage`, `minPriceAed` (lowest available, non-on_request unit price matching the unit filters, decimal string or null) | FR-MAP-01–04, BR-08 |
| `GET /map/projects/count?bbox&<filters>` | `{ total }`, for the "Show N projects" button of a filter popover | FR-FLT-09 |
| `GET /map/filter-options` | emirates with their communities (both names, centre), developers with published projects, property types and layouts (with bedrooms) | FR-FLT-02/03/07 |
| `GET /search?q=` (2–100 characters) | `{ projects, communities, developers }`, top 8 each, both names; projects carry `stage` (BR-06) and `lng`/`lat`, communities `lng`/`lat` and their emirate | FR-FLT-01, NFR-02 |

### Filters (groups AND-ed)

- Location: `communityIds`, `emirateIds` (an emirate id means the whole emirate; the screen sends
  the emirate only when none of its communities is ticked): `community_id IN … OR parent_id IN …`.
- Developers `developerIds`; stage `stages`.
- Price (BR-03): `priceMin`, `priceMax` (decimal strings) + `currency`; converted to AED exactly with
  decimal.js and the latest rate (RatesReader), compared as numeric with no rounding before the
  comparison (change D). A currency that is not enabled answers 400 CURRENCY_NOT_ENABLED. A non-AED
  price filter is echoed as `{ currency, aedPerUnit, effectiveDate, minAed, maxAed }`.
- Handover: `handoverFrom`, `handoverTo` (`2027Q1`) compared on year × 4 + quarter of the expected
  handover only, never actual_handover_date (BR-05); `ready=true`; range and Ready together are OR-ed
  (answer 4).
- Unit filters: `propertyTypeIds`, `layoutIds`, `sizeMin`, `sizeMax` + `areaUnit` (ft² converted to
  m² on the server, BR-04), on the internal area (answer 5).
- BR-09: one EXISTS over units with status = 'available' and every unit filter, price included. An
  on_request unit never counts for a price, even with a stored price (change C). Without unit
  filters a project shows even with no available unit.
- Bbox: `ST_Intersects(location::geometry, ST_MakeEnvelope(…, 4326))`, the flat lng/lat rectangle
  Web Mercator shows.
- Search: `ILIKE '%q%'` with `%` and `_` escaped, ranked prefix first, then similarity, then name;
  published projects only; developers only with a published project. `q` is never logged.

### Deactivated areas and reference items (answer 1)

An emirate or community is offered in the filter options and in search when it is active or still
has a published project (an emirate: in any of its communities). A property type or layout is
offered when it is active or used by an available unit of a published project. Closes the open item
of 2026-11-10.

### Performance (NFR-01, NFR-02)

A `reih_load` database (migrate, demo seed for a broker login with DEMO_USER_PASSWORD, load seed),
its URL set for the API process only (change J). k6 through Docker (grafana/k6 pinned by tag and
sha256 digest), scripts in /perf, credentials only from environment variables at run time, through
Caddy (the browser's path). Scenarios: the whole UAE with no filter (5,000 features), Dubai, Dubai
with every filter, random boxes at zoom 10 to 14; search with 2- and 3-character, Arabic and English
queries. Record p95, compressed and uncompressed payload sizes, EXPLAIN ANALYZE. A migration 0004 only
with evidence; a Caddy `encode` side commit only if the UAE payload justifies it, with size and time
before and after.

### Tests (named with IDs)

Roles on every endpoint: broker and agency_admin 200, data_operator and platform_admin 403, no
session 401; two agencies see the same results. BR-08 (draft and archived never appear in map,
count, search, options). FR-MAP-02 (stage). FR-MAP-04 (inside the box only, edges included, bad box
400, total = features = count). One test per filter group: FR-FLT-02, 03, 04 (AED, USD at the latest
rate, a boundary value, disabled currency 400), 05 (range only, Ready only, both; actual handover
ignored), 06, 07 (property type, 6+ layout, size in m² and ft²). BR-09 (one matching available unit
stays; only matching unit sold disappears; unit A matches price only and unit B layout only →
disappears). Change C (on_request price ignored). FR-FLT-09 (no filter = every project of the box).
FR-FLT-01 (1 character 400, partial case-insensitive Arabic and English, top 8, `%` and `_` literal).
BR-06 (search returns stage for upcoming projects). Answer 1 (a deactivated community with a
published project is offered; one without is not; same for layouts). Domain unit tests without a
database; contract tests.

### Demo projects on the map (change I)

docs/progress.md asks to check the 30 demo projects; any point in the sea is corrected in the demo
seed as a separate side commit. Seeds use ON CONFLICT DO NOTHING, so an existing database keeps the
old points until the owner resets or reseeds it (ask first).

## P5.2 — frontend (fresh session)

- `/[locale]/map` is the home of broker and agency_admin: "/" and the default post-login destination
  go there, the top bar's Home becomes Map; `?next=` rules unchanged. First confirm with the owner
  where the HealthPanel goes (see Findings). Update tests that expect the old home.
- Full-bleed page; the search box in the top bar, as in file 05.
- MapLibre through the existing dynamic load-maplibre.ts (worker fix kept), OpenFreeMap Liberty with
  the attribution expanded, opens on Dubai, zoom buttons, mouse and touch. Rotation and pitch off
  (drag rotate, touch rotate, pitch), so getBounds() is the visible rectangle (change F).
- GeoJSON source with `cluster: true`; clusters, price pills (AED only, answer 2: pills and the
  panel placeholder show AED only; FR-LOC-01 is shown in this phase by the price filter's chip and tag, with
  the AED range and the rate date from priceFilter) and the amber
  upcoming diamond are HTML buttons placed from the clustered source, bounded in number and updated
  by id, not recreated on every render; report the largest marker count on the load data. A click on
  a cluster zooms with getClusterExpansionZoom; a cluster that cannot expand (same spot or max zoom)
  still zooms to the maximum and keeps its count (change G). The upcoming marker's aria-label says
  Preliminary (BR-06). Legend; the map is a labelled region with an aria-live count.
- TanStack Query with AbortSignal (stale requests cancelled), reload on moveend (debounced 250 ms)
  and on filter change, previous markers kept while loading; the locale is in the query key.
- Search: suggestions after 2 characters, grouped Projects, Communities, Developers (combobox and
  listbox); upcoming projects show Preliminary. A project centres the map and opens the panel; a
  community moves the map to it; a developer is added to the developer filter, the view does not
  move, and the chip and tag show it (answer 3).
- Filter chips and popovers for Location, Developer, Price, Handover, Stage, Unit type ("Internal
  area" for size, answer 5); each popover has Clear and "Show N projects"; chips show their count,
  groups in use are marked; removable tags, Clear all, "N projects match". No per-option counts
  (answer 10). No "More filters" (FR-FLT-08 is Should). A shared popover component (focus trap, Esc,
  focus return).
- Currency and area-unit buttons in the top bar on PATCH /me/preferences, in their own commit:
  changing the currency clears the price filter, changing the area unit clears the size filter;
  tags and count update (answer 8).
- Filters and the map view (centre, zoom) are kept in sessionStorage, read in try/catch and validated
  with the contracts schema, invalid data ignored; nothing in the address (answer 9, FR-MAP-06 stays
  Should).
- States from file 05c: loading, no match with Clear all, error with Retry.
- Phone (06b): "Filters · N" opens a full-screen sheet, tags scroll sideways, a selected pin opens the
  bottom card.
- Project panel placeholder: name, stage, Preliminary for upcoming (BR-06), the AED price only
  (answer 2, corrected 2026-12-06: no converted price in this phase; it comes with the Phase 6
  project card, FR-PRJ-02, FR-UNT-02, where the P6 plan decides its source); Close returns the focus
  to the pin with the same view. No "In this area" list (FR-MAP-05, Phase 9).
- e2e (apps/e2e/tests/map-explorer.spec.ts, own published projects through the API): FR-MAP-01 (Dubai,
  attribution, worker served); FR-FLT-09 (Dubai + 2 bedrooms + max price → count changes → Clear all
  brings back the starting count); FR-FLT-01; FR-MAP-02 (a pin opens the panel with that project's
  name; Close returns the focus to the pin with the same view); FR-MAP-03 (cluster click zooms;
  clusters plus pins add up to the total); NFR-12 (failure then Retry); NFR-07 (phone); en and ar
  without MISSING_MESSAGE or FORMATTING_ERROR. The keyboard review script in apps/e2e/screens runs on
  the map page in en and ar.
- P5.2e: one `next build` + `next start` check of broker-web's map with APP_URL and OPS_URL set at
  build time (decision 2026-11-08); record the result; if it fails, tell the owner before changing
  code (answer 13).

## Answers and changes not named above (added 2026-12-06, owner)

They were part of the approved plan but missing from this file by label.

- Answer 12: the P0.4 map spike summary in docs/decisions.md (done in P5.0, be959b2).
- Change B (BR-06): upcoming projects carry the Preliminary label wherever they appear in this
  phase: the panel placeholder, project suggestions in search (so /search returns stage for
  projects), and the upcoming marker's aria-label. Tested with the ID.
- Change H: e2e: clicking a pin opens the placeholder panel with that project's name (FR-MAP-02),
  and Close returns focus to the pin with the same view. In P5.2f, run the keyboard review script in
  apps/e2e/screens on the map page, en and ar.

## Commits

P5.0 this file and the spike summary. P5.1a contracts + content read methods + repository tests;
P5.1b explore module + API tests; P5.1c /perf, measurements, decisions (0004 and the Caddy side
commit only if justified); side commit for demo points in the sea if any. **Stop after P5.1c** with
the report (hashes, test counts, p95 and payload sizes, differences from the plan, verdict per ID).
P5.2a route, Map link, full-bleed shell, popover; P5.2b map, markers, clusters, legend, zoom, states;
P5.2c search; P5.2d filters; P5.2 currency and area-unit buttons; P5.2e phone layout, panel
placeholder, production build check; P5.2f e2e and the en/ar review.

Rules: one pnpm/turbo command at a time, never during a Playwright run, check for empty dist/*.js
after e2e; k6 only when no pnpm/turbo command and no Playwright run is active; side fixes in their own
commits; ask before any reset, rebase, history rewrite, reseed or dropping reih_load; nothing ticked;
no push.

## Decisions to record (docs/decisions.md)

Answer 1 (closes the open item of 2026-11-10); answer 3 (SRS silent); answer 11 (no Arabic letter
normalisation in search — أ/إ/آ/ا, ة/ه, ى/ي — known limit, likely fix an expression index on
normalised names in a migration, P8 if time allows); the k6 image and digest; the measurements.
