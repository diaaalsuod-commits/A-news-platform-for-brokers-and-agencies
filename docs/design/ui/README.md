# REIH UI reference (design phase D)

Static HTML screens that the code must match. They follow `docs/design/ui-prototype-v2.pdf` (the owner's adopted prototype, 7 pages) screen by screen; only functional points were changed (listed below). Open `index.html` in a browser; every page loads `tokens.css`.

These files are a **visual and behavioural reference**, not production code: rebuild them with the shared components in `packages/ui` and the i18n messages, never copy the HTML into the apps.

## Tokens (from the prototype, contrast-checked)

| Role | Value | Contrast |
|---|---|---|
| Primary teal (buttons, active nav, selected pin) | `#0F6B6B` | white text 6.3:1 |
| Teal text on tint (verified, available) | `#0B5050` on `#E6F2F1` | 8.1:1 |
| Navy (ops sidebar, dark buttons, clusters) | `#0F172A` | white 17.9:1, `#9CA3AF` 7.0:1 |
| Text | `#111827` | 16.3–17.7:1 |
| Muted text | `#5B6472` (the PDF's `#6B7280` fails on `#F4F5F7`: 4.43:1) | 5.5:1 on `#F4F5F7` |
| Background / surface | `#F4F5F7` / `#FFFFFF` | — |
| Dividers, table rules | `#E5E7EB` | decorative |
| Form-field borders | `#848B98` (the PDF's `#D1D5DB` is 1.47:1) | 3.4:1 |
| Amber marker / badge text | `#B45309` / `#92400E` on `#FEF3C7` | 5.0:1 / 6.4:1 |
| Danger | `#B91C1C` | 6.5:1 |

Type: IBM Plex Sans (Latin) and IBM Plex Sans Arabic (Arabic), tabular figures. Radius 8 px for controls, 12 px for panels. Shadows only on things floating over the map. In the build the fonts are self-hosted (SIL OFL); the Google Fonts import in `tokens.css` is for viewing these files only.

`tokens.css` uses logical properties (`inline-start`, `inline-end`), so `dir="rtl"` mirrors a screen without extra rules.

## Functional changes from the PDF

1. **Seller tab (FR-PRJ-07).** The project panel has six tabs: Information, Units, Amenities, Payment plans, Documents & videos, Seller. The Seller tab uses the seller card of PDF page 2.
2. **Should items are marked.** The "In this area" list (FR-MAP-05), the reveal counter (FR-CNT-02), favorites (FR-FAV-01), presentation mode (FR-CAT-08), price history (FR-UNT-05), units import (FR-DAT-12), catalog themes (FR-CAT-09), member limit (FR-ADM-09), overview and logs (FR-ADM-07/08/10) carry a "Should" badge. They are built in Phase 9 (D-01).
3. **Operations keeps the current structure.** Data Operator: Developers, Sales contacts, Areas, Projects, Needs verification. Units, payment plans and media are tabs of the project editor (approved and tested in P4.4), not sidebar pages as in PDF page 6.
4. **Needs verification** lists never-verified projects first, then the oldest verification (API order), and names the stale threshold as a setting (default 14 days), never a fixed text. The Verify panel uses the implemented fields: date (UAE today, not in the future), source, optional notes.
5. **Password rule:** 10 characters (SRS FR-ACC-01). The PDF said 12.
6. **Copy:** button labels say the action, no trailing arrows; every screen exists in Arabic (RTL) and English (LTR); numbers and dates inside Arabic text are wrapped left-to-right.

## Screens

| File | Screen | Requirements |
|---|---|---|
| 01-log-in.html, 01-log-in-ar.html | Log in, with error, lockout and session-ended states | FR-ACC-02 |
| 02-activate-account.html | Activate account (PDF p7, Arabic) + invalid link | FR-ACC-01 |
| 03-reset-password.html | Request link and set new password | FR-ACC-03 |
| 04-profile.html | Profile and preferences, change password | FR-ACC-03/05/06 |
| 05-map.html, 05-map-ar.html | Map explorer + project panel (PDF p1) | FR-MAP-01–04, FR-FLT-01–09, FR-PRJ-01–03/07/08 |
| 05b-map-search-and-filter.html | Search suggestions, Location filter (pattern for every filter group) | FR-FLT-01/02 |
| 05c-map-states.html | Map loading, no match, error | NFR-12, NFR-17 |
| 06-project-panel-tabs.html | Units, Amenities, Payment plans, Documents, Seller, header variants (Preliminary, Stale) | FR-PRJ-03–07/09, FR-UNT-01, FR-CNT-01/03 |
| 06b-phone.html | Map and project card on a phone | NFR-07 |
| 07-units.html | Full units list + unit card + seller (PDF p2) | FR-UNT-01–04 |
| 08-add-to-catalog.html | Add to catalog dialog + toast | FR-CAT-01 |
| 09-catalog-library.html | Catalog library + empty state | FR-CAT-07 |
| 10-catalog-builder.html | Catalog builder, settings, versions (PDF p3) | FR-CAT-01–06 |
| 11-catalog-pdf.html | PDF cover, project page (PDF p4), contact and disclaimer | FR-CAT-04/06, BR-06/11 |
| 12-presentation.html | Presentation mode (Should) | FR-CAT-08 |
| 13-favorites.html | Favorites (Should) | FR-FAV-01 |
| 14-agency.html | Agency branding with preview + team (PDF p5) | FR-AGY-01–04 |
| 15-developers.html, 15b-developer.html | Developers list and page | FR-DAT-01 |
| 16-sales-contacts.html | Sales contacts list and dialog | FR-DAT-02 |
| 17-areas.html | Emirates and communities | FR-DAT-03, FR-LOC-04 |
| 18-projects.html | Projects list (server paging) | FR-DAT-04 |
| 19-project-details.html … 19e-project-units.html | Project editor tabs + publish checklist | FR-DAT-04–09 |
| 20-needs-verification.html | Needs verification + Verify (PDF p6) | FR-DAT-10 |
| 21-units-import.html | Units import (Should) | FR-DAT-12 |
| 22-agencies.html | Agencies, first admin, suspension | FR-ADM-01/02 |
| 23-staff.html | Staff | FR-ADM-03 |
| 24-reference-data.html | Reference data | FR-ADM-04 |
| 25-currencies-settings.html | Currencies, rates, settings | FR-ADM-05/06 |
| 26-overview.html, 26b-logs.html | Overview, reveal and audit logs (Should) | FR-ADM-07/08/10 |
| 27-states.html | Loading, empty, error, error summary, confirm, status lines | NFR-12/14/17 |

## Quality checks applied

UI/UX Pro Max guidance used for these screens: the map is a labelled region with a text summary and the results list as its text alternative; filter chips wrap instead of clipping; failed forms keep the entered values, show inline errors and a focusable error summary; wide tables sit in a horizontal-scroll box; the active nav item is marked; icons are SVG, never emoji; reduced motion is respected. Frontend-design guidance: the prototype's look is kept; trust signals (price, Verified, Stale, Preliminary) are the strongest visual elements and everything else stays quiet.
