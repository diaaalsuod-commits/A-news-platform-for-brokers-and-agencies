# Phase S — retarget REIH to Syria (Damascus first)

> **Status: done, 18 December 2026.** Steps S0 to S10 are finished on branch `phase-s`; the last code commit is
> `7a2dc48`, followed by docs commits only. Full `pnpm test` on `d728b38`: 1,945 of 1,945. Full `pnpm e2e` on
> `344f534`: 92 of 92. After those runs only the seeded phone numbers changed (`7a2dc48`), checked with the
> tests of the affected files (486 passed), not with the full suites. The details are in `docs/decisions.md`.
> Open: the supervisor's approval of the market change, and the diagrams of section 6.

Inserted by the project owner on 2026-12-18, after Phase 7 closed (64/64 Must FRs) and before Phase 8.
Requirements: `docs/srs.md` v4.0 (decision D-04). Supervisor approval of the market change is pending; the
owner asks for it in parallel. Nothing here adds or removes a requirement: the counts stay 78 FR, 17 NFR, 16 BR.

## 1. Owner decisions (2026-12-18)

| # | Decision |
|---|---|
| 1 | Market: Syria. All 14 governorates in the reference data; Damascus first: both maps open on Damascus, and the demonstration data covers Damascus and Rural Damascus. |
| 2 | Base currency: the Syrian pound (SYP), the new pound introduced in January 2026 (1 new = 100 old). The US dollar is not used anywhere: not as the base, not as a display currency, not in seeds, messages, PDFs, tests or fixtures. |
| 3 | Areas: square metres only. The square-foot option is removed everywhere (preferences, catalog settings, presentation mode, conversions, the `area_unit` type). |
| 4 | The interface opens in Arabic (new users, catalogs, the login page); English stays complete. |
| 5 | Areas are governorates and districts (`emirate` → `governorate`, `community` → `district`). |
| 6 | Time: Asia/Damascus, UTC+3 all year; daily limits use the Syria calendar day. Numbers keep Latin digits (ar-SY formats with `numberingSystem: 'latn'`). |
| 7 | License fields: ORN → office license number; BRN → broker license number; trade license → commercial registration number. |
| 8 | Ownership types of the Syrian market replace freehold/leasehold: green title deed (طابو أخضر), court ruling (حكم محكمة), regulatory shares (أسهم تنظيمية), temporary register (سجل مؤقت). The lease term is removed. |

Assumption to confirm with the owner before S2: display currencies stay (FR-LOC-01, FR-ADM-05) with EUR, AED,
SAR and TRY, disabled until the Platform Admin enables them; a rate is "SYP per one unit".

## 2. Rules for this phase

- Plan first: S0 is an inventory and a detailed plan, no code. The owner reviews it before S1.
- Two steps, so a failure is easy to place: S1 moves every market value into one module **with the UAE values
  unchanged** (no behaviour change; the full suite must pass with no test edited except imports and names).
  Only later steps change the values.
- Each schema change is a justified migration (0005 onwards), checked with `pnpm db:generate` showing no drift.
- The development database is reseeded; there is no production data. Old catalog versions in the development
  database are discarded with the reseed, so BR-11 is not broken for any real user.
- The P8 item "clean up the leftover E2E test data" is done here, because the database is reseeded anyway.
- The usual rules of CLAUDE.md apply: one pnpm/turbo command at a time, none while Playwright runs, the empty
  `dist` check after e2e, side fixes in their own commits, no push, nothing ticked.
- A guard test fails if `USD`, `dollar` or `دولار` appears in the message files, the seeds, the PDF templates or
  the e2e fixtures.
- Ticks: the 64 ticked FRs stay ticked only if the full suite and the full e2e pass at the end of the phase. The
  owner re-checks the IDs whose text or criterion changed in v4.0: FR-ACC-05, FR-ACC-06, FR-AGY-01, FR-MAP-01,
  FR-FLT-01, FR-FLT-02, FR-PRJ-01, FR-PRJ-02, FR-UNT-02, FR-CAT-03, FR-LOC-01 to FR-LOC-04, FR-DAT-03,
  FR-DAT-04, FR-DAT-05, FR-DAT-08, FR-ADM-01, FR-ADM-05.

## 3. Steps

| Step | Content | Notes |
|---|---|---|
| S0 | Inventory: every reference to UAE, AED, Dubai, emirate, community, sqft/ft², ORN, BRN, trade license, freehold/leasehold, lease term, Asia/Dubai, +971 and `en` defaults, in code, tests, seeds, fixtures, messages, PDF templates and docs, grouped by step below, with counts. Confirm the ISO 4217 code of the new pound (SYP unless a new code was assigned). Detailed plan with commits and tests. | No code |
| S1 | One market module (for example `apps/api/src/config/market.ts`, re-exported for the UI and the worker): country, time zone and offset, bounding box, map view, base currency code, default language, phone example. Rename `uae-day` → `market-day`, `uae-bounds` → `market-bounds`, `UAE_VIEW` → `MARKET_VIEW`, error `outside_uae` → `outside_market` (and the messages). **UAE values kept.** | Full suite unchanged |
| S2 | Base currency SYP. Migration: `price_aed` → `price_syp`, `aed_per_unit` → `syp_per_unit`, `aed_per_unit_used` → `syp_per_unit_used`, `service_charge_aed_sqm` → `service_charge_syp_sqm`, defaults `'AED'` → `'SYP'`, constraint and index names. Contracts (`priceAed` → `priceSyp` and the rest), API, UI, PDF templates and snapshot fields; `AED_FIXED` → `BASE_CURRENCY_FIXED`. SYP is shown in whole pounds; storage keeps numeric(14,2). | Largest step |
| S3 | Governorates and districts: `ALTER TYPE area_level RENAME VALUE` (emirate → governorate, community → district), contract fields, routes, policies (`not_emirate` → `not_governorate`), screens, messages. | |
| S4 | Square metres only: drop `users.pref_area_unit`, `catalogs.area_unit` and the `area_unit` type; remove the conversion, the preference control and the catalog setting; areas and price per area always in m². | |
| S5 | License fields and ownership: `agency_branding.orn` → `office_license_no`, `users.brn` → `broker_license_no`, `agencies.trade_license_no` → `commercial_registration_no` (and the error codes and messages); new `ownership_type` values (decision 8) and drop `lease_term_years` with its check. | |
| S6 | Switch the values to Syria in the market module: Asia/Damascus UTC+3, the Syria box (about 35.5 to 42.5 east, 32.2 to 37.4 north; a box, not the border), both maps open on Damascus, ar-SY with Latin digits, default language `ar` for new users and catalogs. A test checks the fixed offset against `Intl` for Asia/Damascus on several dates. | |
| S7 | Reference and demonstration data (D-02, fictional): the 14 governorates with approximate centres; districts of Damascus (for example Mezzeh, Kafr Sousa, Al-Malki, Abu Rummaneh, Al-Muhajirin, Al-Midan, Al-Mazraa, Al-Qassaa, Rukn al-Din, Dummar) and of Rural Damascus (for example Jaramana, Sahnaya, Qudsaya, Yaafour, Al-Tall); SYP and the display currencies with dated demo rates in SYP per unit; property types, layouts and unit names as used in Syria; invented developers and projects in those districts, with self-made or freely licensed images whose license is recorded (BR-14). No real developer or project names. | Reseed; old E2E data gone |
| S8 | Texts in both languages: every message that names the UAE, AED, dirham, emirate, community, ORN, BRN, trade license, ft², freehold or leasehold; the PDF disclaimer ("Prices are in Syrian pounds (SYP)"); the terms placeholder. The no-dollar guard test. | |
| S9 | Tests: unit, API and e2e fixtures move to SYP and to points inside Damascus that no other test uses; the catalog-branding test uses EUR as the converted currency. Then, one at a time on the final HEAD: lint and typecheck with `--force`, `pnpm test`, the full `pnpm e2e`, the empty `dist` check. | |
| S10 | Docs: `docs/decisions.md` (one entry per step), `docs/progress.md` (names of IDs whose text changed), `docs/design/ui/README.md` (screens that changed), `docs/code-structure-ar.md`, and a note that the ERD and class diagrams must be redrawn for the renamed columns (P10 report material). | |

Approximate centres for the governorates (WGS 84, longitude, latitude; city centres, good enough for the
demonstration): Damascus 36.2919, 33.5132 · Rural Damascus 36.4000, 33.5700 · Aleppo 37.1343, 36.2021 ·
Homs 36.7234, 34.7308 · Hama 36.7578, 35.1318 · Latakia 35.7804, 35.5317 · Tartus 35.8866, 34.8890 ·
Idlib 36.6339, 35.9306 · Daraa 36.1063, 32.6189 · As-Suwayda 36.5662, 32.7090 · Quneitra 35.8247, 33.1259 ·
Deir ez-Zor 40.1408, 35.3359 · Raqqa 39.0130, 35.9528 · Al-Hasakah 40.7480, 36.5024.

## 4. Risks

- Supervisor approval of the market change (asked in parallel; the code work is reversible until merged).
- The ISO code of the new pound: confirmed in S0; it lives only in the market module.
- Map detail in Damascus comes from OpenStreetMap through OpenFreeMap: check it visually in S6.
- Slow connections in Syria: image and PDF sizes are reviewed in P8.
- Real names: the demonstration data stays fictional (D-02, BR-15).

## 5. Estimate

About 4 to 6 working days of Claude Code sessions, one step per session from S2 on. Phase 8 starts after S10.

## 6. Diagrams to redraw (report material, P10)

These files in `docs/design/` still show the names of the UAE market. The reference is `docs/design/schema.sql`, which
matches the database. They are redrawn with the report, not before:

- `erd.svg`, `db_1_accounts.svg`, `db_2_content.svg`, `db_3_broker_work.svg`
- `class_all.svg` and `class_5_enums.svg` (`class_4_services.svg` has no old name in its text)
- `architecture.svg`, which has one old term
- `REIH_Activity_Sequence_Diagrams.pdf`, where a step names a currency, an area unit or an area

| Old name | New name |
|---|---|
| `units.price_aed` | `units.price_syp` |
| `exchange_rates.aed_per_unit` | `exchange_rates.syp_per_unit` |
| `catalog_versions.aed_per_unit_used` | `catalog_versions.syp_per_unit_used` |
| `projects.service_charge_aed_sqm` | `projects.service_charge_syp_sqm` |
| `projects.community_id` | `projects.district_id` |
| `agencies.trade_license_no` | `agencies.commercial_registration_no` |
| `agency_branding.orn` | `agency_branding.office_license_no` |
| `users.brn` | `users.broker_license_no` |
| `users.pref_area_unit`, `catalogs.area_unit`, type `area_unit` | removed |
| `projects.lease_term_years` | removed |
| `area_level`: emirate, community | governorate, district |
| `ownership_type`: freehold, leasehold | green_title_deed, court_ruling, regulatory_shares, temporary_register |
| Defaults `'AED'`, `'en'`, `'AE'` | `'SYP'`, `'ar'`, `'SY'` |
