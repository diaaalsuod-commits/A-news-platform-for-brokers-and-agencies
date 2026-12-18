# Phase S — S0 inventory

> **Closed, 18 December 2026.** Phase S is done (status, commits and results: `docs/plans/phase-s-syria.md`). This
> file stays as the record of what the code held before S1. The matches that remain outside `docs/` on purpose: AED as
> a display currency, the applied migrations, the tests that check the old values are refused or ignored, the
> experiments in `spikes/`, and the font licenses.

Step S0 of `docs/plans/phase-s-syria.md`. It lists every place that holds a value or a name of the UAE
market, as of commit 1635c07 (branch `phase-s`, 2026-12-18). Docs only: no code changed.

## 1. Method

- `git grep -P` on tracked files. Not searched: `pnpm-lock.yaml`, `spikes/` (throwaway experiments),
  `apps/api/src/database/migrations/meta/*_snapshot.json` (written by drizzle-kit), and the two
  Phase S plan files.
- One pattern per step. The pattern of each step:

| Step | Pattern (PCRE) |
|---|---|
| S1 | `uae[-_A-Z]`, `[a-z]Uae`, `\bUae`, `UAE_[A-Z]`, `outside_uae`, `isInsideUae`, `ar-AE`, `en-AE`, `Asia/Dubai` |
| S2 | `\bAED\b`, `(?<![a-z])aed`, `[a-z]Aed`, `Aed[A-Z]`, `dirham`, `درهم`, `د.إ` |
| S3 | `emirate`, `communit` (any case), `إمارة`, `إمارات`, `المجتمعات`, `مجتمع سكني` |
| S4 | `sqft`, `ft²`, `areaUnit`, `area_unit`, `AREA_UNIT`, `SQFT_PER_SQM`, `10.7639`, `قدم²`, `قدم مربع`, `square feet/foot` |
| S5 | `orn`/`ORN`, `brn`/`BRN` (whole words), `trade licen(s/c)e`, `TRADE_LICEN`, `freehold`, `leasehold`, `lease term`, `leaseTerm`, `LEASE_TERM`, `تملّك حر`, `حق انتفاع`, `مدة الانتفاع`, `الرخصة التجارية`, `رقم تسجيل الوسيط/المكتب` |
| S6 | `Asia/Dubai`, `UTC+4`, `+04:00`, `4 * 60 * 60_000`, `ar-AE`, `en-AE`, `defaultLocale`, `DEFAULT 'en'`, `default('en')`, `?? 'en'`, the UAE box numbers (51.4, 56.6, 22.4, 26.5), `Dubai`, `دبي`, `+971`, `'AE'`, `\bAE\b` |
| USD | `USD`, `usd` (whole words), `dollar`, `دولار` |

- Each matching file is placed in one category: **code** (`apps/*/src`, `packages/*/src` outside the
  ones below), **migrations**, **seeds** (`apps/api/src/database/seeders`, `apps/api/src/console`),
  **messages** (`packages/i18n/src/messages`), **pdf** (`apps/pdf-worker/src`), **tests** (`*.test.ts(x)`,
  `apps/api/tests`, `apps/pdf-worker/test`, `test-render.tsx`), **e2e** (`apps/e2e`, `perf`), **docs**
  (`docs/`, `*.md`).
- A file can count under several steps (for example `content.seeder.ts` names AED, emirates, ft² and
  Dubai). The S1 and S6 patterns overlap on `ar-AE`, `en-AE` and `Asia/Dubai`: S1 renames, S6 changes the value.
- Coordinates inside the UAE are not found by a name. A search for UAE longitude/latitude pairs
  (`55.27, 25.2`, `lng: 55.x`, `POINT(55.x 25.x)`) finds **34 files**, the lower bound: tests that build
  points by arithmetic are not found and are listed under S9 by reading the fixtures.

## 2. Summary: files (hits) per step

S7 to S10 are not separate searches. They are the seeds, messages + pdf, tests + e2e and docs columns
of the rows S1 to S6, plus the items named in section 4.

| Step | code | migrations | seeds | messages | pdf | tests | e2e | docs | all |
|---|---|---|---|---|---|---|---|---|---|
| S1 | 28 (79) | – | 1 (2) | 2 (4) | 2 (5) | 21 (85) | 12 (36) | 5 (16) | **71 (227)** |
| S2 | 49 (269) | 2 (13) | 2 (12) | 2 (46) | 2 (16) | 37 (381) | 12 (103) | 32 (135) | **138 (975)** |
| S3 | 41 (358) | 2 (5) | 2 (29) | 2 (71) | 1 (1) | 38 (332) | 17 (134) | 30 (86) | **133 (1016)** |
| S4 | 37 (150) | 1 (3) | – | 2 (14) | 2 (7) | 17 (71) | 6 (26) | 19 (54) | **84 (325)** |
| S5 | 30 (102) | 1 (7) | 3 (9) | 2 (33) | 1 (5) | 24 (90) | 5 (9) | 20 (49) | **86 (304)** |
| S6 | 21 (36) | 1 (3) | 3 (13) | 2 (12) | 2 (6) | 42 (102) | 14 (42) | 30 (86) | **115 (300)** |
| USD | – | – | 1 (2) | – | – | 19 (106) | 4 (19) | 13 (19) | **37 (146)** |

The file lists are in section 6.

## 3. What is stored where today

### 3.1 Database (migrations 0001 to 0004; `docs/design/schema.sql` matches)

| Item | Stored as today | Changes in |
|---|---|---|
| Ownership type | enum `ownership_type ('freehold','leasehold')`; `projects.ownership_type NOT NULL`, no default | S5 |
| Lease term | `projects.lease_term_years smallint NULL`; check `projects_check`: `ownership_type = 'freehold' OR lease_term_years IS NOT NULL` | S5 |
| Area level | enum `area_level ('emirate','community')`; `areas.level NOT NULL`; check `areas_check`: `(level = 'community') = (parent_id IS NOT NULL)` | S3 |
| Project's area | `projects.community_id uuid NOT NULL`, FK `projects_community_id_fk` → `areas(id)` | S3 |
| Country | `areas.country_code char(2) NOT NULL DEFAULT 'AE'`; written only by `area.repository.ts` | S3 (default) and S7 (data) |
| Area unit | enum `area_unit ('sqm','sqft')`; `users.pref_area_unit NOT NULL DEFAULT 'sqm'`; `catalogs.area_unit NOT NULL DEFAULT 'sqm'` | S4 |
| Language | enum `lang_code ('ar','en')`; `users.pref_language NOT NULL DEFAULT 'en'`; `catalogs.language NOT NULL DEFAULT 'en'` | S6 |
| Base currency | row `('AED','د.إ','درهم إماراتي','UAE Dirham', is_enabled true)` inserted by migration 0002 | S2 |
| Currency defaults | `users.pref_currency char(3) NOT NULL DEFAULT 'AED'` (FK `users_pref_currency_fk`); `catalogs.currency_code char(3) NOT NULL DEFAULT 'AED'` (FK `catalogs_currency_fk`) | S2 |
| Unit price | `units.price_aed numeric(14,2)`; checks `units_price_aed_check`, `units_check` (`status = 'on_request' OR price_aed IS NOT NULL`); index `units_filter_idx` includes the column | S2 |
| Price history trigger | function `log_unit_change()` (migration 0002) reads `NEW.price_aed` / `OLD.price_aed` in its body | S2 |
| Rates | `exchange_rates.aed_per_unit numeric(18,8)`, check `exchange_rates_aed_per_unit_check` | S2 |
| Rate used by a PDF | `catalog_versions.aed_per_unit_used numeric(18,8)`; `catalog_versions.snapshot jsonb` (schemaVersion 1) | S2 (and S3–S5 for the snapshot) |
| Service charge | `projects.service_charge_aed_sqm numeric(10,2)` | S2 |
| Agency registration | `agencies.trade_license_no varchar(50) NOT NULL`, unique `agencies_trade_license_no_key` | S5 |
| Office number | `agency_branding.orn varchar(30)` | S5 |
| Broker number | `users.brn varchar(30)` | S5 |

The test `apps/api/tests/feature/database/schema.integration.test.ts` compares the migrated database with
`schema.sql`: tables, enums (with sort order), columns **with their `attnum`**, defaults, constraints,
indexes, triggers, **function bodies (`prosrc`)**, and the rows of `currencies` and `settings`.

### 3.2 Code constants

| Item | Where | Changes in |
|---|---|---|
| UAE day helpers (`uaeDate`, `uaeDayStart`, `isFutureUaeDate`, `uaeDaysBetween`, `UAE_OFFSET_MS`) | `apps/api/src/support/localization/uae-day.ts` | S1 (names), S6 (offset) |
| A second copy of UAE time (`UAE_TIME_ZONE = 'Asia/Dubai'`, `UAE_OFFSET_MS`, `uaeIso`, `uaeToday`) | `packages/ui/src/utils/format.ts` | S1, S6 |
| A third copy (UAE day, UTC+4) | `apps/pdf-worker/src/render/format.ts` | S1, S6 |
| Bounding box `UAE_BOUNDS`, `isInsideUae` | `apps/api/src/policies/content/uae-bounds.policy.ts` | S1, S6 |
| Map view `UAE_VIEW` (copy of the box) | `packages/ui/src/map/map-model.ts` | S1, S6 |
| Number locales `ar-AE` / `en-AE` | API `support/localization/formatters.ts` (`ar-AE`, Latin digits only because ar-AE defaults to them); UI `view-models/project-model.ts` and pdf-worker `render/format.ts` (`ar-AE-u-nu-latn`); pdf-worker `render/renderer.ts` (`ar-AE` / `en-AE` for the page) | S1, S6 |
| `defaultLocale = 'en'` | `packages/i18n/src/index.ts`; used by `packages/ui/src/routing.ts`, `i18n-request.ts` and the API's `accept-language.ts` | S6 |
| `?? 'en'` fallbacks | `services/auth/invitation.service.ts:144`, `services/catalog/catalog.service.ts:110` | S6 |
| `BASE_CURRENCY = 'AED'` | `packages/contracts/src/admin.ts:305` | S2 |
| `SQFT_PER_SQM = '10.7639'` and the conversions | `apps/api/src/support/localization/conversions.ts` | S4 |
| `AED_THOUSAND`, `AED_MILLION`, `AED_BILLION` (map price pills) | `packages/ui/src/view-models/explore-model.ts:451` | S2 |
| `LEASE_TERM_MAX_YEARS` | `packages/contracts/src/content.ts` | S5 |
| `COMMUNITY_ZOOM = 13` | `packages/ui/src/views/explore/map-explorer.tsx:56` | S3 |
| Phone examples `+971501234567` | contracts comments, 4 message keys in each language | S6 / S8 |
| Map explorer start view `DUBAI_VIEW = { lng: 55.2708, lat: 25.2048, zoom: 10 }` (not named in the plan) | `packages/ui/src/view-models/explore-model.ts:327`, used by `views/explore/map-explorer.tsx:224` | S1 (name), S6 (Damascus) |

## 4. Names that change

### 4.1 Routes

No route path changes: there is no `emirate`, `community`, `aed` or `unit` word in a path. The area screens
and endpoints are `/content/areas`, the map `/map`, the search `/search`. What changes is query parameters,
request and response fields (4.2).

### 4.2 Contract fields (packages/contracts)

| Step | Today | Becomes (proposal) | Where |
|---|---|---|---|
| S2 | `BASE_CURRENCY = 'AED'` | `'SYP'` (value in S2; the name stays) | admin.ts |
| S2 | `moneySchema.aed` | `syp` | project-card.ts (all money in responses and the snapshot) |
| S2 | `displayRateSchema.aedPerUnit`; rate request `aedPerUnit` | `sypPerUnit` | project-card.ts, admin.ts |
| S2 | `priceAed`, `priceAedSchema` | `priceSyp`, `priceSypSchema` | units.ts |
| S2 | `serviceChargeAedPerSqm` | `serviceChargeSypPerSqm` | content.ts |
| S2 | `minPriceAed`, `minAed`, `maxAed` | `minPriceSyp`, `minSyp`, `maxSyp` | explore.ts |
| S2 | `currency` query default `'AED'` | `'SYP'` | explore.ts, project-card.ts |
| S3 | `emirateIds`, `communityIds` (map/search query) | `governorateIds`, `districtIds` | explore.ts |
| S3 | `emirates`, `communities`, `filterEmirateSchema`, `filterCommunitySchema`, `emirate` | `governorates`, `districts`, `filterGovernorateSchema`, `filterDistrictSchema`, `governorate` | explore.ts |
| S3 | `community`, `communityId` | `district`, `districtId` | content.ts, project-card.ts, explore.ts, catalog.ts |
| S3 | `areaLevelValues ['emirate','community']` | `['governorate','district']` | enums.ts |
| S4 | `areaUnitValues`, `areaUnitSchema`, `AreaUnit`; `areaUnit` in profile, preferences, catalog settings, explore and project queries, responses | removed | enums.ts, account.ts, auth.ts, catalog.ts, explore.ts, project-card.ts |
| S5 | `tradeLicenseNo` | `commercialRegistrationNo` | admin.ts |
| S5 | `orn`, `ornSchema` | `officeLicenseNo`, `officeLicenseNoSchema` (spelling: open question 5) | agency.ts, catalog.ts |
| S5 | `brn` | `brokerLicenseNo` | account.ts, auth.ts, catalog.ts |
| S5 | `ownershipTypeValues ['freehold','leasehold']` | the four values of decision 8 (codes: open question 4) | enums.ts |
| S5 | `leaseTermYears` | removed | content.ts, project-card.ts, catalog.ts |

### 4.3 Error and validation codes

| Step | Code today | Kind | Becomes |
|---|---|---|---|
| S1 | `outside_uae` | validation (`area.policy.ts`) | `outside_market` |
| S1 | `location_outside_uae` | publish blocker (contracts content.ts, `project.policy.ts`, `publish-blockers-model.ts`) | `location_outside_market` |
| S2 | `AED_FIXED` | HTTP error | `BASE_CURRENCY_FIXED` |
| S3 | `not_emirate` | validation | `not_governorate` |
| S3 | `not_community` | validation | `not_district` |
| S3 | `community_missing` | publish blocker | `district_missing` |
| S5 | `TRADE_LICENSE_TAKEN` | HTTP error (409) | `COMMERCIAL_REGISTRATION_TAKEN` |
| S5 | `required` / `not_allowed` on `leaseTermYears` | validation (`project.policy.ts:70-74`) | removed with the field |

The plan names `outside_uae` and `not_emirate` only; the other six are added here. The message keys
`errors.*`, `validation.server.*` and `content.projects.publish.blockers.*` follow the codes.

### 4.4 Catalog snapshot (`catalogSnapshotSchema`, `schemaVersion: 1`)

| Step | Field today | Becomes |
|---|---|---|
| S2 | `rate.aedPerUnit` | `rate.sypPerUnit` |
| S2 | every money object `{ aed, converted }` (unit prices, price per area, service charge, plan amounts) | `{ syp, converted }` |
| S3 | `projects[].community` | `projects[].district` |
| S4 | `areaUnit` | removed |
| S5 | `agency.orn` | `agency.officeLicenseNo` |
| S5 | `broker.brn` | `broker.brokerLicenseNo` |
| S5 | `projects[].leaseTermYears` | removed; `ownershipType` gets the new values |

Proposal: `schemaVersion` becomes 2 in S2 and stays 2 to the end of the phase (open question 7 of the S0 report).
The other catalog responses also change: `catalogSettingsSchema.areaUnit`, `catalogDetailSchema.areaUnit`,
`catalogVersionSchema.rate`, `catalogProjectItemSchema.details.community`.

## 5. Other findings for the plan

1. Three copies of the UAE time code (API, UI, pdf-worker). S1 replaces them with one module in a package
   all three already depend on: `packages/contracts` (the API, the UI and the pdf-worker all import it;
   nothing imports `apps/api`).
2. `ar-SY` defaults to Arabic-Indic digits in Node 24.14 (ICU 78.2, CLDR 48):
   `new Intl.NumberFormat('ar-SY').format(1234567.5)` → `١٬٢٣٤٬٥٦٧٫٥`; `ar-SY-u-nu-latn` → `1,234,567.5`.
   The API's `formatters.ts` uses plain `ar-AE` today (Latin only because that is ar-AE's default), so
   S6 must add `-u-nu-latn` there too.
3. CLDR gives SYP 0 fraction digits (`maximumFractionDigits: 0` for every locale tried), and rounds
   (`1234567.5` → `1,234,568`); ISO 4217 gives it 2 minor units. Whole-pound display needs a rounding
   rule (open question 6 of the S0 report).
4. Asia/Damascus in Node's tz 2025c: +03:00 on 2022-07-15, 2022-12-15, 2026-01-15 and 2026-07-15.
5. The schema test compares column `attnum`s. A `DROP COLUMN` (S4: `users.pref_area_unit`,
   `catalogs.area_unit`; S5: `projects.lease_term_years`) leaves a gap that a fresh `schema.sql` cannot
   reproduce.
6. The filter state is kept in `sessionStorage` under the names `emirateId` / `communityIds` (`explore-model.ts`, "answer 9").
7. `apps/pdf-worker/test/local-map.ts` and `nfr-04.timing.ts` hold UAE coordinates for the map snapshot in the PDF tests.
8. Demonstration images are generated by the seed (`LICENSE_NOTE = 'self-produced'`); there are no image files to replace.
9. Locale tags change more than digits (Node 24.14, long date of 2026-12-17): `en-AE` and `en-GB` →
   "17 December 2026", but `en-SY` → "December 17, 2026"; `ar-AE` → "17 ديسمبر 2026", `ar-SY-u-nu-latn` →
   "17 كانون الأول 2026" (Levantine month names). The English tag of S6 is a choice (open question 8).
10. The ISO 4217 list published by SIX on 2026-09-17 (`list-one.xml`) has one entry for the SYRIAN ARAB
    REPUBLIC: Syrian Pound, `SYP`, numeric 760, 2 minor units; no other code starts with `SY`.

## 6. File lists (path (hits))

### S1 names (uae-day, uae-bounds, UAE_VIEW, outside_uae, locale tags)

- **code** (28): apps/api/src/policies/admin/rates.policy.ts (2), apps/api/src/policies/catalog/snapshot.policy.ts (2), apps/api/src/policies/content/area.policy.ts (2), apps/api/src/policies/content/project.policy.ts (9), apps/api/src/policies/content/sales-contact.policy.ts (2), apps/api/src/policies/content/uae-bounds.policy.ts (6), apps/api/src/repositories/content/project.repository.ts (1), apps/api/src/services/admin/currency.service.ts (3), apps/api/src/services/admin/rates-reader.service.ts (2), apps/api/src/services/content/project-publishing.service.ts (2), apps/api/src/services/content/project.service.ts (2), apps/api/src/services/projects/project-query.service.ts (2), apps/api/src/support/localization/formatters.ts (2), apps/api/src/support/localization/index.ts (1), apps/api/src/support/localization/uae-day.ts (9), packages/contracts/src/content.ts (1), packages/ui/src/i18n-request.ts (1), packages/ui/src/map/map-model.ts (2), packages/ui/src/map/map-picker.tsx (2), packages/ui/src/utils/form-issues.ts (1), packages/ui/src/utils/format.ts (8), packages/ui/src/view-models/project-model.ts (2), packages/ui/src/view-models/publish-blockers-model.ts (1), packages/ui/src/view-models/verify-form-model.ts (3), packages/ui/src/views/admin/currencies-settings.tsx (4), packages/ui/src/views/content/sales-contacts.tsx (3), packages/ui/src/views/content/verify-dialog.tsx (2), packages/ui/src/views/explore/filter-bar.tsx (2)
- **seeds** (1): apps/api/src/database/seeders/admin.seeder.ts (2)
- **messages** (2): packages/i18n/src/messages/ar.json (2), packages/i18n/src/messages/en.json (2)
- **pdf** (2): apps/pdf-worker/src/render/format.ts (3), apps/pdf-worker/src/render/renderer.ts (2)
- **tests** (21): apps/api/tests/feature/admin/admin-currencies-settings.e2e.test.ts (10), apps/api/tests/feature/content/content-areas.e2e.test.ts (3), apps/api/tests/feature/content/content-media.e2e.test.ts (2), apps/api/tests/feature/content/content-publish-race.e2e.test.ts (2), apps/api/tests/feature/content/content-publish.e2e.test.ts (7), apps/api/tests/feature/content/content-restore.e2e.test.ts (3), apps/api/tests/feature/content/project-read-model.e2e.test.ts (3), apps/api/tests/feature/database/seeds.integration.test.ts (1), apps/api/tests/feature/projects/project-query.e2e.test.ts (4), apps/api/tests/unit/admin/rates.policy.test.ts (3), apps/api/tests/unit/content/area.policy.test.ts (2), apps/api/tests/unit/content/project.policy.test.ts (7), apps/api/tests/unit/content/uae-bounds.policy.test.ts (13), apps/api/tests/unit/middleware/http-exception.filter.test.ts (1), apps/api/tests/unit/support/localization/localization.test.ts (1), apps/api/tests/unit/support/localization/uae-day.test.ts (14), packages/ui/src/content-helpers.test.ts (1), packages/ui/src/map/map-model.test.ts (3), packages/ui/src/utils/format.test.ts (3), packages/ui/src/view-models/publish-blockers-model.test.ts (1), packages/ui/src/views/catalog/test-render.tsx (1)
- **e2e** (12): apps/e2e/screens/capture.spec.ts (3), apps/e2e/screens/project-card.spec.ts (3), apps/e2e/tests/account.spec.ts (1), apps/e2e/tests/catalog-branding.spec.ts (2), apps/e2e/tests/catalog-builder.spec.ts (3), apps/e2e/tests/catalog-library.spec.ts (2), apps/e2e/tests/content-publish.spec.ts (7), apps/e2e/tests/data-operator.spec.ts (1), apps/e2e/tests/map-explorer.spec.ts (2), apps/e2e/tests/project-card.spec.ts (5), apps/e2e/tests/project-fixture.ts (2), apps/e2e/tests/project-flow.spec.ts (5)
- **docs** (5): docs/areas/content.md (1), docs/decisions.md (8), docs/plans/laravel-mvc-moves.tsv (4), docs/plans/mvc-structure.md (1), docs/plans/phase-6.md (2)

### S2 AED

- **code** (49): apps/api/src/controllers/admin/admin-currencies.controller.ts (2), apps/api/src/models/admin/exchange-rate.model.ts (2), apps/api/src/models/auth/user.model.ts (1), apps/api/src/models/catalog/catalog.model.ts (2), apps/api/src/models/content/project.model.ts (1), apps/api/src/models/content/unit.model.ts (4), apps/api/src/policies/admin/rates.policy.ts (3), apps/api/src/policies/catalog/snapshot.policy.ts (15), apps/api/src/policies/content/unit.policy.ts (7), apps/api/src/policies/explore/criteria.policy.ts (18), apps/api/src/repositories/admin/admin-read.repository.ts (2), apps/api/src/repositories/admin/currency.repository.ts (6), apps/api/src/repositories/catalog/catalog.repository.ts (1), apps/api/src/repositories/content/project-read.repository.ts (24), apps/api/src/repositories/content/project.repository.ts (6), apps/api/src/repositories/content/unit.repository.ts (4), apps/api/src/services/admin/currency.service.ts (10), apps/api/src/services/admin/rates-reader.service.ts (5), apps/api/src/services/auth/me.service.ts (3), apps/api/src/services/catalog/catalog.service.ts (6), apps/api/src/services/content/project.service.ts (1), apps/api/src/services/content/unit.service.ts (5), apps/api/src/services/explore/explore.service.ts (2), apps/api/src/services/projects/project-query.service.ts (11), apps/api/src/support/localization/conversions.ts (9), apps/api/src/support/localization/display.ts (13), apps/api/src/support/localization/index.ts (1), packages/contracts/src/admin.ts (6), packages/contracts/src/catalog.ts (2), packages/contracts/src/content.ts (3), packages/contracts/src/explore.ts (8), packages/contracts/src/project-card.ts (6), packages/contracts/src/units.ts (5), packages/ui/src/styles/styles.css (3), packages/ui/src/utils/decimal.ts (1), packages/ui/src/view-models/explore-model.ts (4), packages/ui/src/view-models/marker-model.ts (5), packages/ui/src/view-models/project-form-model.ts (1), packages/ui/src/view-models/project-model.ts (1), packages/ui/src/view-models/unit-form-model.ts (11), packages/ui/src/views/admin/currencies-settings.tsx (10), packages/ui/src/views/content/project-units.tsx (9), packages/ui/src/views/content/projects.tsx (2), packages/ui/src/views/explore/filter-bar.tsx (9), packages/ui/src/views/explore/map-explorer.tsx (3), packages/ui/src/views/project/information-tab.tsx (1), packages/ui/src/views/project/price.tsx (7), packages/ui/src/views/project/project-panel.tsx (7), packages/ui/src/views/project/unit-card.tsx (1)
- **migrations** (2): apps/api/src/database/migrations/0001_schema.sql (10), apps/api/src/database/migrations/0002_business_rules.sql (3)
- **seeds** (2): apps/api/src/database/seeders/admin.seeder.ts (9), apps/api/src/database/seeders/content.seeder.ts (3)
- **messages** (2): packages/i18n/src/messages/ar.json (23), packages/i18n/src/messages/en.json (23)
- **pdf** (2): apps/pdf-worker/src/render/format.ts (10), apps/pdf-worker/src/render/templates.ts (6)
- **tests** (37): apps/api/tests/feature/admin/admin-currencies-settings.e2e.test.ts (31), apps/api/tests/feature/auth/account.e2e.test.ts (4), apps/api/tests/feature/auth/auth.e2e.test.ts (1), apps/api/tests/feature/auth/catalog-profile.e2e.test.ts (2), apps/api/tests/feature/catalog/catalog.e2e.test.ts (16), apps/api/tests/feature/contacts/contact-numbers-guard.e2e.test.ts (2), apps/api/tests/feature/content/content-projects.e2e.test.ts (4), apps/api/tests/feature/content/content-unit-archive-race.e2e.test.ts (7), apps/api/tests/feature/content/content-units.e2e.test.ts (41), apps/api/tests/feature/content/project-read-model-card.e2e.test.ts (19), apps/api/tests/feature/content/project-read-model-explore.e2e.test.ts (25), apps/api/tests/feature/content/project-read-model.e2e.test.ts (2), apps/api/tests/feature/database/schema.integration.test.ts (9), apps/api/tests/feature/database/seeds.integration.test.ts (2), apps/api/tests/feature/explore/explore.e2e.test.ts (12), apps/api/tests/feature/projects/project-query.e2e.test.ts (44), apps/api/tests/support/content-fixtures.ts (6), apps/api/tests/unit/admin/rates.policy.test.ts (1), apps/api/tests/unit/catalog/snapshot.policy.test.ts (9), apps/api/tests/unit/content/unit.policy.test.ts (9), apps/api/tests/unit/explore/criteria.policy.test.ts (9), apps/api/tests/unit/support/localization/display.test.ts (18), apps/api/tests/unit/support/localization/localization.test.ts (16), apps/pdf-worker/test/fixtures.ts (6), apps/pdf-worker/test/format.test.ts (7), apps/pdf-worker/test/render.e2e.test.ts (4), apps/pdf-worker/test/templates.test.ts (7), apps/pdf-worker/test/worker.e2e.test.ts (2), packages/contracts/src/content.test.ts (2), packages/contracts/src/explore.test.ts (2), packages/ui/src/utils/decimal.test.ts (1), packages/ui/src/view-models/explore-model.test.ts (32), packages/ui/src/view-models/marker-model.test.ts (6), packages/ui/src/view-models/project-form-model.test.ts (5), packages/ui/src/view-models/project-model.test.ts (1), packages/ui/src/view-models/unit-form-model.test.ts (14), packages/ui/src/views/catalog/catalog-builder.test.tsx (3)
- **e2e** (12): apps/e2e/screens/capture.spec.ts (4), apps/e2e/screens/project-card.spec.ts (6), apps/e2e/tests/catalog-branding.spec.ts (4), apps/e2e/tests/catalog-builder.spec.ts (5), apps/e2e/tests/catalog-library.spec.ts (1), apps/e2e/tests/catalog-pdf.spec.ts (3), apps/e2e/tests/content-publish.spec.ts (4), apps/e2e/tests/data-operator.spec.ts (9), apps/e2e/tests/map-explorer.spec.ts (26), apps/e2e/tests/project-card.spec.ts (18), apps/e2e/tests/project-fixture.ts (4), apps/e2e/tests/project-flow.spec.ts (19)
- **docs** (32): docs/areas/admin.md (2), docs/areas/explore.md (4), docs/code-structure-ar.md (2), docs/decisions.md (16), docs/design/architecture.svg (1), docs/design/class_all.svg (6), docs/design/db_2_content.svg (2), docs/design/db_3_broker_work.svg (2), docs/design/erd.svg (2), docs/design/schema.sql (14), docs/design/ui/04-profile.html (1), docs/design/ui/05-map-ar.html (4), docs/design/ui/05-map.html (10), docs/design/ui/05b-map-search-and-filter.html (10), docs/design/ui/06-project-panel-tabs.html (5), docs/design/ui/06b-phone.html (4), docs/design/ui/07-units.html (11), docs/design/ui/08-add-to-catalog.html (1), docs/design/ui/10-catalog-builder.html (4), docs/design/ui/11-catalog-pdf.html (3), docs/design/ui/12-presentation.html (2), docs/design/ui/13-favorites.html (1), docs/design/ui/19-project-details.html (1), docs/design/ui/19e-project-units.html (1), docs/design/ui/25-currencies-settings.html (2), docs/design/ui/README.md (1), docs/plans/p4.4.md (2), docs/plans/phase-5.md (10), docs/plans/phase-6.md (8), docs/plans/phase-7.md (1), docs/progress.md (1), docs/srs.md (1)

### S3 emirate / community

- **code** (41): apps/api/src/controllers/content/areas.controller.ts (1), apps/api/src/models/content/area.model.ts (1), apps/api/src/models/content/project.model.ts (3), apps/api/src/policies/catalog/snapshot.policy.ts (2), apps/api/src/policies/content/area.policy.ts (7), apps/api/src/policies/content/project.policy.ts (3), apps/api/src/policies/explore/criteria.policy.ts (4), apps/api/src/repositories/content/area.repository.ts (3), apps/api/src/repositories/content/project-read.repository.ts (72), apps/api/src/repositories/content/project.repository.ts (18), apps/api/src/services/catalog/catalog.service.ts (1), apps/api/src/services/content/area.service.ts (11), apps/api/src/services/content/index.ts (1), apps/api/src/services/content/project-read-model.service.ts (5), apps/api/src/services/content/project.service.ts (18), apps/api/src/services/content/publish-gate.service.ts (2), apps/api/src/services/explore/explore.service.ts (2), apps/api/src/services/projects/project-query.service.ts (1), apps/ops-web/src/app/[locale]/areas/page.tsx (1), packages/contracts/src/catalog.ts (2), packages/contracts/src/content.ts (7), packages/contracts/src/enums.ts (1), packages/contracts/src/explore.ts (10), packages/contracts/src/project-card.ts (1), packages/ui/fonts/LICENSE-IBM-Plex-Sans (1), packages/ui/fonts/LICENSE-IBM-Plex-Sans-Arabic (1), packages/ui/src/map/map-model.ts (1), packages/ui/src/view-models/explore-model.ts (37), packages/ui/src/view-models/project-form-model.ts (2), packages/ui/src/view-models/publish-blockers-model.ts (1), packages/ui/src/views/catalog/add-to-catalog.tsx (1), packages/ui/src/views/catalog/catalog-items.tsx (1), packages/ui/src/views/content/areas.tsx (33), packages/ui/src/views/content/needs-verification.tsx (3), packages/ui/src/views/content/projects.tsx (48), packages/ui/src/views/explore/filter-bar.tsx (31), packages/ui/src/views/explore/map-explorer.tsx (5), packages/ui/src/views/explore/search-box.tsx (11), packages/ui/src/views/project/information-tab.tsx (1), packages/ui/src/views/project/project-panel.tsx (3), packages/ui/src/views/project/units-screen.tsx (1)
- **migrations** (2): apps/api/src/database/migrations/0001_schema.sql (4), apps/api/src/database/migrations/0002_business_rules.sql (1)
- **seeds** (2): apps/api/src/database/seeders/admin.seeder.ts (1), apps/api/src/database/seeders/content.seeder.ts (28)
- **messages** (2): packages/i18n/src/messages/ar.json (43), packages/i18n/src/messages/en.json (28)
- **pdf** (1): apps/pdf-worker/src/render/templates.ts (1)
- **tests** (38): apps/api/tests/feature/admin/admin-reference.e2e.test.ts (6), apps/api/tests/feature/auth/account.e2e.test.ts (1), apps/api/tests/feature/catalog/catalog-foreign-keys.e2e.test.ts (4), apps/api/tests/feature/catalog/catalog.e2e.test.ts (3), apps/api/tests/feature/contacts/contact-numbers-guard.e2e.test.ts (2), apps/api/tests/feature/contacts/contact-reveal.e2e.test.ts (3), apps/api/tests/feature/content/content-areas.e2e.test.ts (98), apps/api/tests/feature/content/content-developers.e2e.test.ts (2), apps/api/tests/feature/content/content-media.e2e.test.ts (3), apps/api/tests/feature/content/content-payment-plans.e2e.test.ts (3), apps/api/tests/feature/content/content-plan-default-race.e2e.test.ts (3), apps/api/tests/feature/content/content-projects.e2e.test.ts (15), apps/api/tests/feature/content/content-publish-race.e2e.test.ts (3), apps/api/tests/feature/content/content-publish.e2e.test.ts (3), apps/api/tests/feature/content/content-restore.e2e.test.ts (3), apps/api/tests/feature/content/content-sales-contacts.e2e.test.ts (3), apps/api/tests/feature/content/content-unit-archive-race.e2e.test.ts (1), apps/api/tests/feature/content/content-units.e2e.test.ts (3), apps/api/tests/feature/content/project-read-model-card.e2e.test.ts (3), apps/api/tests/feature/content/project-read-model-explore.e2e.test.ts (40), apps/api/tests/feature/content/project-read-model.e2e.test.ts (5), apps/api/tests/feature/database/schema.integration.test.ts (7), apps/api/tests/feature/database/seeds.integration.test.ts (17), apps/api/tests/feature/explore/explore.e2e.test.ts (20), apps/api/tests/feature/projects/project-query.e2e.test.ts (4), apps/api/tests/support/content-fixtures.ts (11), apps/api/tests/unit/catalog/snapshot.policy.test.ts (1), apps/api/tests/unit/content/area.policy.test.ts (13), apps/api/tests/unit/content/project.policy.test.ts (4), apps/api/tests/unit/content/uae-bounds.policy.test.ts (4), apps/api/tests/unit/explore/criteria.policy.test.ts (5), apps/pdf-worker/test/fixtures.ts (3), packages/contracts/src/content.test.ts (9), packages/contracts/src/explore.test.ts (3), packages/ui/src/content-helpers.test.ts (1), packages/ui/src/view-models/explore-model.test.ts (17), packages/ui/src/view-models/project-form-model.test.ts (4), packages/ui/src/views/catalog/catalog-builder.test.tsx (2)
- **e2e** (17): apps/e2e/screens/capture.spec.ts (12), apps/e2e/screens/catalogue.ts (2), apps/e2e/screens/project-card.spec.ts (4), apps/e2e/tests/catalog-branding.spec.ts (1), apps/e2e/tests/catalog-builder.spec.ts (2), apps/e2e/tests/catalog-library.spec.ts (1), apps/e2e/tests/catalog-pdf.spec.ts (1), apps/e2e/tests/content-publish.spec.ts (17), apps/e2e/tests/data-operator.spec.ts (39), apps/e2e/tests/map-explorer.spec.ts (26), apps/e2e/tests/project-card.spec.ts (6), apps/e2e/tests/project-fixture.ts (13), apps/e2e/tests/project-flow.spec.ts (2), apps/e2e/tests/support.ts (1), perf/map.js (5), perf/README.md (1), perf/search.js (1)
- **docs** (30): docs/areas/content.md (2), docs/code-structure-ar.md (3), docs/decisions.md (18), docs/design/class_5_enums.svg (2), docs/design/class_all.svg (1), docs/design/db_2_content.svg (2), docs/design/schema.sql (5), docs/design/ui/01-log-in-ar.html (1), docs/design/ui/02-activate-account.html (1), docs/design/ui/05-map.html (1), docs/design/ui/05b-map-search-and-filter.html (5), docs/design/ui/06b-phone.html (1), docs/design/ui/07-units.html (1), docs/design/ui/10-catalog-builder.html (1), docs/design/ui/11-catalog-pdf.html (1), docs/design/ui/17-areas.html (4), docs/design/ui/18-projects.html (1), docs/design/ui/19-project-details.html (2), docs/design/ui/19b-project-amenities.html (1), docs/design/ui/19c-project-media.html (1), docs/design/ui/19d-project-plans.html (1), docs/design/ui/19e-project-units.html (1), docs/design/ui/27-states.html (1), docs/design/ui/README.md (3), docs/plans/p4.4.md (11), docs/plans/phase-5.md (9), docs/plans/phase-6.md (2), docs/progress.md (2), docs/srs.md (1), README.md (1)

### S4 sqft / area unit

- **code** (37): apps/api/src/models/auth/user.model.ts (2), apps/api/src/models/catalog/catalog.model.ts (2), apps/api/src/policies/catalog/snapshot.policy.ts (5), apps/api/src/policies/explore/criteria.policy.ts (3), apps/api/src/repositories/auth/user.repository.ts (4), apps/api/src/repositories/catalog/catalog.repository.ts (3), apps/api/src/services/auth/account.service.ts (1), apps/api/src/services/auth/me.service.ts (1), apps/api/src/services/auth/user-directory.service.ts (3), apps/api/src/services/catalog/catalog.service.ts (6), apps/api/src/services/projects/project-query.service.ts (8), apps/api/src/support/database/enums.ts (2), apps/api/src/support/localization/conversions.ts (7), apps/api/src/support/localization/display.ts (10), apps/api/src/support/localization/formatters.ts (5), apps/api/src/support/localization/index.ts (1), packages/contracts/src/account.ts (2), packages/contracts/src/auth.ts (2), packages/contracts/src/catalog.ts (6), packages/contracts/src/enums.ts (3), packages/contracts/src/explore.ts (5), packages/contracts/src/project-card.ts (5), packages/ui/src/hooks/use-project-card.ts (3), packages/ui/src/view-models/explore-model.ts (6), packages/ui/src/view-models/project-model.ts (2), packages/ui/src/views/account/profile.tsx (9), packages/ui/src/views/catalog/catalog-builder.tsx (1), packages/ui/src/views/catalog/catalog-items.tsx (7), packages/ui/src/views/catalog/catalog-settings.tsx (6), packages/ui/src/views/explore/filter-bar.tsx (2), packages/ui/src/views/explore/map-explorer.tsx (3), packages/ui/src/views/explore/preference-buttons.tsx (9), packages/ui/src/views/project/information-tab.tsx (1), packages/ui/src/views/project/unit-card.tsx (3), packages/ui/src/views/project/unit-parts.tsx (5), packages/ui/src/views/project/units-screen.tsx (6), packages/ui/src/views/project/units-tab.tsx (1)
- **migrations** (1): apps/api/src/database/migrations/0001_schema.sql (3)
- **messages** (2): packages/i18n/src/messages/ar.json (7), packages/i18n/src/messages/en.json (7)
- **pdf** (2): apps/pdf-worker/src/render/format.ts (3), apps/pdf-worker/src/render/templates.ts (4)
- **tests** (17): apps/api/tests/feature/auth/account.e2e.test.ts (5), apps/api/tests/feature/auth/auth.e2e.test.ts (2), apps/api/tests/feature/auth/catalog-profile.e2e.test.ts (3), apps/api/tests/feature/catalog/catalog.e2e.test.ts (4), apps/api/tests/feature/contacts/contact-numbers-guard.e2e.test.ts (1), apps/api/tests/feature/explore/explore.e2e.test.ts (4), apps/api/tests/feature/projects/project-query.e2e.test.ts (10), apps/api/tests/unit/catalog/snapshot.policy.test.ts (2), apps/api/tests/unit/explore/criteria.policy.test.ts (2), apps/api/tests/unit/support/localization/display.test.ts (11), apps/api/tests/unit/support/localization/localization.test.ts (13), apps/pdf-worker/test/fixtures.ts (1), apps/pdf-worker/test/format.test.ts (2), packages/contracts/src/explore.test.ts (3), packages/ui/src/view-models/explore-model.test.ts (3), packages/ui/src/view-models/project-model.test.ts (1), packages/ui/src/views/catalog/catalog-builder.test.tsx (4)
- **e2e** (6): apps/e2e/screens/project-card.spec.ts (4), apps/e2e/tests/map-explorer.spec.ts (8), apps/e2e/tests/project-card.spec.ts (5), apps/e2e/tests/project-fixture.ts (1), apps/e2e/tests/project-flow.spec.ts (6), perf/project-card.js (2)
- **docs** (19): docs/areas/projects.md (1), docs/decisions.md (5), docs/design/class_5_enums.svg (5), docs/design/class_all.svg (2), docs/design/db_1_accounts.svg (2), docs/design/db_3_broker_work.svg (2), docs/design/erd.svg (1), docs/design/schema.sql (3), docs/design/ui/04-profile.html (1), docs/design/ui/05-map.html (3), docs/design/ui/05b-map-search-and-filter.html (3), docs/design/ui/06-project-panel-tabs.html (2), docs/design/ui/07-units.html (7), docs/design/ui/10-catalog-builder.html (4), docs/design/ui/12-presentation.html (1), docs/design/ui/19-project-details.html (1), docs/plans/phase-5.md (2), docs/plans/phase-6.md (8), docs/progress.md (1)

### S5 ORN, BRN, trade license, freehold/leasehold, lease term

- **code** (30): apps/api/src/controllers/auth/me.controller.ts (1), apps/api/src/models/agency/agency.model.ts (3), apps/api/src/models/auth/user.model.ts (1), apps/api/src/models/content/project.model.ts (2), apps/api/src/policies/catalog/snapshot.policy.ts (6), apps/api/src/policies/content/project.policy.ts (7), apps/api/src/repositories/agency/agency.repository.ts (6), apps/api/src/repositories/agency/branding.repository.ts (3), apps/api/src/repositories/auth/user.repository.ts (3), apps/api/src/repositories/content/project-read.repository.ts (3), apps/api/src/repositories/content/project.repository.ts (5), apps/api/src/services/agency/agency.service.ts (6), apps/api/src/services/auth/me.service.ts (1), apps/api/src/services/auth/user-directory.service.ts (2), apps/api/src/services/content/project.service.ts (4), apps/api/src/services/projects/project-query.service.ts (1), packages/contracts/src/account.ts (1), packages/contracts/src/admin.ts (3), packages/contracts/src/agency.ts (2), packages/contracts/src/auth.ts (1), packages/contracts/src/catalog.ts (3), packages/contracts/src/content.ts (5), packages/contracts/src/enums.ts (1), packages/contracts/src/project-card.ts (1), packages/ui/src/view-models/project-form-model.ts (5), packages/ui/src/views/account/profile.tsx (6), packages/ui/src/views/admin/agencies.tsx (7), packages/ui/src/views/agency/agency-settings.tsx (4), packages/ui/src/views/content/projects.tsx (7), packages/ui/src/views/project/information-tab.tsx (2)
- **migrations** (1): apps/api/src/database/migrations/0001_schema.sql (7)
- **seeds** (3): apps/api/src/console/e2e-fixtures.ts (1), apps/api/src/database/seeders/agency.seeder.ts (6), apps/api/src/database/seeders/content.seeder.ts (2)
- **messages** (2): packages/i18n/src/messages/ar.json (17), packages/i18n/src/messages/en.json (16)
- **pdf** (1): apps/pdf-worker/src/render/templates.ts (5)
- **tests** (24): apps/api/tests/feature/admin/admin-agencies.e2e.test.ts (10), apps/api/tests/feature/admin/admin-reference.e2e.test.ts (1), apps/api/tests/feature/agency/agency-branding.e2e.test.ts (4), apps/api/tests/feature/auth/account.e2e.test.ts (7), apps/api/tests/feature/auth/auth.e2e.test.ts (1), apps/api/tests/feature/auth/catalog-profile.e2e.test.ts (3), apps/api/tests/feature/catalog/catalog.e2e.test.ts (2), apps/api/tests/feature/content/content-media.e2e.test.ts (1), apps/api/tests/feature/content/content-projects.e2e.test.ts (14), apps/api/tests/feature/content/content-publish-race.e2e.test.ts (1), apps/api/tests/feature/content/content-publish.e2e.test.ts (1), apps/api/tests/feature/content/content-restore.e2e.test.ts (1), apps/api/tests/feature/content/project-read-model.e2e.test.ts (4), apps/api/tests/feature/database/schema.integration.test.ts (1), apps/api/tests/feature/database/seeds.integration.test.ts (8), apps/api/tests/feature/projects/project-query.e2e.test.ts (1), apps/api/tests/support/content-fixtures.ts (1), apps/api/tests/support/identity-app.ts (1), apps/api/tests/unit/agency/branding.policy.test.ts (5), apps/api/tests/unit/catalog/snapshot.policy.test.ts (4), apps/api/tests/unit/content/project.policy.test.ts (7), apps/pdf-worker/test/fixtures.ts (4), packages/contracts/src/content.test.ts (1), packages/ui/src/view-models/project-form-model.test.ts (7)
- **e2e** (5): apps/e2e/screens/capture.spec.ts (2), apps/e2e/tests/admin-agency.spec.ts (1), apps/e2e/tests/map-explorer.spec.ts (1), apps/e2e/tests/project-card.spec.ts (2), apps/e2e/tests/project-fixture.ts (3)
- **docs** (20): docs/areas/agency.md (1), docs/decisions.md (10), docs/design/class_5_enums.svg (2), docs/design/class_all.svg (4), docs/design/db_1_accounts.svg (3), docs/design/db_2_content.svg (1), docs/design/erd.svg (3), docs/design/schema.sql (6), docs/design/ui/04-profile.html (1), docs/design/ui/05-map.html (1), docs/design/ui/05b-map-search-and-filter.html (1), docs/design/ui/06b-phone.html (1), docs/design/ui/11-catalog-pdf.html (8), docs/design/ui/14-agency.html (1), docs/design/ui/19-project-details.html (1), docs/design/ui/22-agencies.html (1), docs/plans/p4.4.md (1), docs/plans/phase-6.md (1), docs/plans/phase-7.md (1), docs/srs.md (1)

### S6 values (Asia/Dubai, UTC+4, UAE box, Dubai, +971, AE, en defaults)

- **code** (21): apps/api/src/controllers/content/areas.controller.ts (1), apps/api/src/models/auth/user.model.ts (1), apps/api/src/models/catalog/catalog.model.ts (1), apps/api/src/models/content/area.model.ts (1), apps/api/src/policies/auth/link.policy.ts (1), apps/api/src/policies/content/project.policy.ts (1), apps/api/src/policies/content/uae-bounds.policy.ts (1), apps/api/src/services/auth/invitation.service.ts (1), apps/api/src/services/catalog/catalog.service.ts (1), apps/api/src/support/localization/accept-language.ts (2), apps/api/src/support/localization/formatters.ts (2), apps/api/src/support/localization/uae-day.ts (4), packages/contracts/src/account.ts (1), packages/contracts/src/content.ts (2), packages/i18n/src/index.ts (1), packages/ui/src/i18n-request.ts (2), packages/ui/src/map/map-model.ts (3), packages/ui/src/routing.ts (3), packages/ui/src/utils/format.ts (3), packages/ui/src/view-models/explore-model.ts (1), packages/ui/src/view-models/project-model.ts (3)
- **migrations** (1): apps/api/src/database/migrations/0001_schema.sql (3)
- **seeds** (3): apps/api/src/console/e2e-fixtures.ts (1), apps/api/src/database/seeders/agency.seeder.ts (5), apps/api/src/database/seeders/content.seeder.ts (7)
- **messages** (2): packages/i18n/src/messages/ar.json (6), packages/i18n/src/messages/en.json (6)
- **pdf** (2): apps/pdf-worker/src/render/format.ts (4), apps/pdf-worker/src/render/renderer.ts (2)
- **tests** (42): apps/api/tests/feature/admin/admin-agencies.e2e.test.ts (4), apps/api/tests/feature/admin/admin-currencies-settings.e2e.test.ts (1), apps/api/tests/feature/admin/admin-reference.e2e.test.ts (1), apps/api/tests/feature/agency/agency-branding.e2e.test.ts (2), apps/api/tests/feature/auth/account.e2e.test.ts (6), apps/api/tests/feature/auth/auth.e2e.test.ts (2), apps/api/tests/feature/auth/catalog-profile.e2e.test.ts (4), apps/api/tests/feature/catalog/catalog.e2e.test.ts (2), apps/api/tests/feature/contacts/contact-numbers-guard.e2e.test.ts (4), apps/api/tests/feature/contacts/contact-reveal.e2e.test.ts (2), apps/api/tests/feature/content/content-areas.e2e.test.ts (9), apps/api/tests/feature/content/content-developers.e2e.test.ts (1), apps/api/tests/feature/content/content-projects.e2e.test.ts (1), apps/api/tests/feature/content/content-publish-race.e2e.test.ts (1), apps/api/tests/feature/content/content-publish.e2e.test.ts (1), apps/api/tests/feature/content/content-restore.e2e.test.ts (1), apps/api/tests/feature/content/content-sales-contacts.e2e.test.ts (5), apps/api/tests/feature/content/content-units.e2e.test.ts (2), apps/api/tests/feature/content/project-read-model.e2e.test.ts (2), apps/api/tests/feature/database/schema.integration.test.ts (1), apps/api/tests/feature/database/seeds.integration.test.ts (2), apps/api/tests/feature/explore/explore.e2e.test.ts (1), apps/api/tests/feature/projects/project-query.e2e.test.ts (2), apps/api/tests/feature/support/log-safety.e2e.test.ts (2), apps/api/tests/support/identity-app.ts (2), apps/api/tests/unit/catalog/snapshot.policy.test.ts (4), apps/api/tests/unit/content/uae-bounds.policy.test.ts (3), apps/api/tests/unit/middleware/http-exception.filter.test.ts (1), apps/api/tests/unit/support/http/log-safety.test.ts (2), apps/api/tests/unit/support/http/logger.options.test.ts (3), apps/api/tests/unit/support/localization/localization.test.ts (1), apps/pdf-worker/test/fixtures.ts (8), apps/pdf-worker/test/format.test.ts (1), apps/pdf-worker/test/templates.test.ts (1), packages/contracts/src/content.test.ts (6), packages/i18n/src/index.test.ts (2), packages/ui/src/map/map-model.test.ts (2), packages/ui/src/view-models/explore-model.test.ts (1), packages/ui/src/view-models/project-model.test.ts (2), packages/ui/src/view-models/verify-form-model.test.ts (1), packages/ui/src/views/catalog/catalog-builder.test.tsx (2), packages/ui/src/views/catalog/test-render.tsx (1)
- **e2e** (14): apps/e2e/screens/capture.spec.ts (8), apps/e2e/screens/keyboard.spec.ts (2), apps/e2e/screens/project-card.spec.ts (5), apps/e2e/tests/account.spec.ts (1), apps/e2e/tests/admin-agency.spec.ts (1), apps/e2e/tests/catalog-branding.spec.ts (1), apps/e2e/tests/content-publish.spec.ts (1), apps/e2e/tests/data-operator.spec.ts (5), apps/e2e/tests/map-explorer.spec.ts (5), apps/e2e/tests/project-fixture.ts (2), apps/e2e/tests/project-flow.spec.ts (4), perf/map.js (2), perf/README.md (3), perf/search.js (2)
- **docs** (30): docs/decisions.md (9), docs/design/class_all.svg (2), docs/design/db_3_broker_work.svg (1), docs/design/schema.sql (3), docs/design/ui/04-profile.html (2), docs/design/ui/05-map-ar.html (4), docs/design/ui/05-map.html (6), docs/design/ui/05b-map-search-and-filter.html (11), docs/design/ui/06-project-panel-tabs.html (2), docs/design/ui/06b-phone.html (3), docs/design/ui/07-units.html (2), docs/design/ui/10-catalog-builder.html (3), docs/design/ui/11-catalog-pdf.html (6), docs/design/ui/12-presentation.html (1), docs/design/ui/13-favorites.html (1), docs/design/ui/14-agency.html (2), docs/design/ui/15b-developer.html (1), docs/design/ui/16-sales-contacts.html (4), docs/design/ui/17-areas.html (4), docs/design/ui/18-projects.html (3), docs/design/ui/19-project-details.html (2), docs/design/ui/19b-project-amenities.html (1), docs/design/ui/19c-project-media.html (1), docs/design/ui/19d-project-plans.html (1), docs/design/ui/19e-project-units.html (1), docs/design/ui/20-needs-verification.html (3), docs/design/ui/22-agencies.html (1), docs/design/ui/README.md (1), docs/plans/phase-5.md (4), docs/plans/phase-6.md (1)

### USD / dollar (guard test)

- **seeds** (1): apps/api/src/database/seeders/admin.seeder.ts (2)
- **tests** (19): apps/api/tests/feature/admin/admin-access.e2e.test.ts (3), apps/api/tests/feature/admin/admin-currencies-settings.e2e.test.ts (9), apps/api/tests/feature/auth/account.e2e.test.ts (6), apps/api/tests/feature/catalog/catalog.e2e.test.ts (13), apps/api/tests/feature/contacts/contact-numbers-guard.e2e.test.ts (4), apps/api/tests/feature/database/seeds.integration.test.ts (4), apps/api/tests/feature/explore/explore.e2e.test.ts (12), apps/api/tests/feature/projects/project-query.e2e.test.ts (16), apps/api/tests/unit/catalog/snapshot.policy.test.ts (4), apps/api/tests/unit/explore/criteria.policy.test.ts (7), apps/api/tests/unit/support/localization/display.test.ts (7), apps/pdf-worker/test/format.test.ts (3), apps/pdf-worker/test/render.e2e.test.ts (3), apps/pdf-worker/test/templates.test.ts (7), packages/contracts/src/catalog.test.ts (1), packages/contracts/src/explore.test.ts (2), packages/ui/src/view-models/explore-model.test.ts (2), packages/ui/src/view-models/project-model.test.ts (1), packages/ui/src/views/catalog/catalog-builder.test.tsx (2)
- **e2e** (4): apps/e2e/screens/project-card.spec.ts (3), apps/e2e/tests/catalog-branding.spec.ts (10), apps/e2e/tests/project-card.spec.ts (5), perf/project-card.js (1)
- **docs** (13): CLAUDE.md (1), docs/areas/admin.md (1), docs/areas/explore.md (2), docs/areas/projects.md (1), docs/decisions.md (3), docs/design/ui/04-profile.html (1), docs/design/ui/07-units.html (3), docs/design/ui/10-catalog-builder.html (1), docs/design/ui/11-catalog-pdf.html (1), docs/design/ui/12-presentation.html (1), docs/design/ui/25-currencies-settings.html (2), docs/plans/phase-5.md (1), docs/plans/phase-6.md (1)
