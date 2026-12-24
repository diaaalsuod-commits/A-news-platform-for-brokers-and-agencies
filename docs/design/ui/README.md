# REIH UI reference (design phase D)

Static HTML screens that the code must match. They follow `docs/design/ui-prototype-v2.pdf` (the owner's adopted prototype, 7 pages) screen by screen; only functional points were changed (listed below). Open `index.html` in a browser; every page loads `tokens.css`.

These files are a **visual and behavioural reference**, not production code: rebuild them with the shared components in `packages/ui` and the i18n messages, never copy the HTML into the apps.

## Market of these files (SRS v4.0, D-04)

The HTML files were drawn for the UAE market of SRS v3.x and were not redrawn. Their layout, states and behaviour still hold; read their example content with these terms:

| In the files | In the product |
|---|---|
| Emirate, community | Governorate (محافظة), district (حي) |
| AED, with USD or EUR beside it | Syrian pound (SYP, ل.س) in whole pounds, with EUR, AED, SAR or TRY beside it |
| m² or ft², and the area unit switch | m² only, and no switch |
| ORN, BRN, trade license | Office license number, broker license number, commercial registration number |
| Freehold, leasehold with a lease term | Green title deed, court ruling, regulatory shares, temporary register; no lease term |
| UAE time, a map of the UAE opening on Dubai | Syria time (UTC+3), a map of Syria opening on Damascus |
| English drawn first, Arabic as a variant | The interface opens in Arabic until the user chooses otherwise |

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
4. **Needs verification** lists never-verified projects first, then the oldest verification (API order), and names the stale threshold as a setting (default 14 days), never a fixed text. The Verify panel uses the implemented fields: date (today in Syria, not in the future), source, optional notes.
5. **Password rule:** 10 characters (SRS FR-ACC-01). The PDF said 12.
6. **Copy:** button labels say the action, no trailing arrows; every screen exists in Arabic (RTL) and English (LTR); numbers inside Arabic text are wrapped left-to-right, and dates ("21 تشرين الأول 2026، 14:10", "21 Oct 2026, 14:10") keep their own direction.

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
| 17-areas.html | Governorates and districts | FR-DAT-03, FR-LOC-04 |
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

## Built differently

Places where the built screen differs from these files on purpose.

| Element | File | What was built | Status |
|---|---|---|---|
| Project panel | 05, 05-ar | The panel floats over the map at the inline end instead of taking its own column, so the map never moves or resizes when a project opens (FR-PRJ-01) | Approved (P5.2) |
| Phone top bar and the "Filters · N" button | 06b | The top bar is taller than in 06b, and "Filters · N" sits in the filter row instead of the top bar | Reviewed in P8.3: about 370 of 844 px. Phase 9, redesigned together with FR-MAP-05 (owner decision, 2026-12-24) |
| Full units list by layout | 07 | One flat table with a Layout column, status, sort and order controls and pages of 20, instead of one table per layout: FR-UNT-03 asks for one list sorted by floor, price, size or layout, and a sort across layouts needs one list. The groups by layout of FR-UNT-01 are the Units tab of the project panel | Approved (P6.3, question 5) |
| Exchange rate in a list of units | 07 | The rate and its date are shown once above the rows; every row still has the converted price with the SYP price beside it (BR-03) | Approved (P6.3, question 3) |
| Unit card picture | 07 | The project's first image with a "Floor plan (PDF)" button when one is linked: floor plans are PDF files, so there is no picture of one to show | Approved (Phase 6, answer 10) |
| "Add to catalog" | 05, 06, 07 | Shown but not active, with a note, until catalogs exist (Phase 7) | Done in P7.3: the buttons of the project card and the unit card are active |
| Project picture in the catalog builder | 10 | No picture beside a project: the catalog's API gives none, and phase P7.3 adds no API field | Approved (P7.3, owner's answer 2) |
| Notes in the catalog builder | 10 | Every item has a note marked for the client or internal, as FR-CAT-02 says ("a note to each item"): a unit's note opens from a ✎ button on its row. The reference showed a note per project only; file 10 now shows a unit's note too | SRS wins (P7.3) |
| "⋯" in the catalog library | 09 | Rename, Duplicate and Delete open in a small dialog, not a menu under the button: the table scrolls inside its box, which would cut a menu off | P7.3 |
| Download in the catalog library | 09 | Active only when the newest version is ready; an older ready PDF is downloaded from the builder's versions | Approved (P7.3, owner's answer 1) |
| Catalogs in the broker top bar | 08 to 10 | A plain "Catalogs" link, with no count, as Needs verification has none | Approved (P7.3, owner's answer 4) |
| Units table of the PDF | 11 | A Status column (Available, Reserved, Sold, On request) beside Unit, Type, Size, Floor and view and Price: a client sees at once which units are still free | Approved (owner, after the P7.3 report) |
| Price history of a unit, "Reveals today: 4 of 30" | 07 | Should items, not built | Phase 9 (FR-UNT-05, FR-CNT-02) |
| Masked phone number | 06 | Dots only, without "+963": no digit of a number is sent before a reveal, so the real country code is not known to the page (FR-CNT-01) | Built in P6.3d |
| Documents: View | 06 | A PDF opens in a new browser tab and a video in a dialog; both have Download | Approved (P6.3 plan) |

## Screens without a reference file

| Screen | Built in |
|---|---|
| Page not found, and "Something went wrong" with Try again, in the language of the address; when the layout itself breaks, one document in both languages | P8.3 |
| "This image could not load", with Try again: gallery, unit card, profile photo, agency logo, developer logo | P6.3, P8.3 |
| The assistant over the map (UC-02.10): a floating panel at the inline start on a large screen, the whole page on a phone; its first time, results as cards, alternatives in amber with «خارج طلبك», the clarifying buttons, waiting, unavailable and listening. Sketch: docs/plans/phase-9.md | AI-4, AI-5 |
| Submit buttons, before the page is ready: disabled, the same text and size, "busy" for assistive technology | P8.3 |

## Not yet built

Reference elements of the screens restyled in design phase D (files 01–04, 14–20, 22–25) that were left out on purpose. "No phase yet" means no step of the build plan covers it; it waits for an owner decision.

| Element | File | Why it is not there | Phase |
|---|---|---|---|
| Favorites in the broker top bar | 04, 14 | The screen does not exist yet (Map came in P5.2, Catalogs in P7.3, without a count) | Phase 9 (Should) |
| The Needs verification count in the ops sidebar | 15–20 | One more request on every page | No phase yet |
| Log in subtitle ("Use the email … invited") and the "logged out after 8 hours" line | 01 | New texts, not approved (D2a) | No phase yet |
| Counts: Projects on Developers and Areas, the governorate and district counts on the Areas tabs, Units on Projects, the Media / Payment plans / Units counters on the editor tabs, Members on Agencies, "N members, 1 invitation" and "N staff, 1 invitation" headings | 14, 15, 17, 18, 19, 22, 23 | The list responses carry no such counts; phase D changes no API or contract | No phase yet (needs API fields) |
| Developer logos (initials) in the developers list | 15 | Not taken into D3a | No phase yet |
| "Developer · district" line under a project's name (list and editor header) | 18, 19 | The list has its own Developer and District columns; the editor header follows the owner's D3 note 2 (name, status, last verified, actions) | No phase yet |
| The publish checklist as a panel always beside the editor | 19b–19e | The checklist opens from Publish, as approved and tested in P4.4 | No phase yet |
| Areas: the edit panel with its centre map beside the list | 17 | Areas are edited in a dialog, as built in P4.4 | No phase yet |
| Area boundary (GeoJSON) upload | 17 | Should item | Phase 9 (FR-DAT-11) |
| The stale threshold in days in the Needs verification intro ("after 14 days") | 20 | The Data Operator does not read the Platform Admin's settings; it needs an API field | No phase yet |
| Agencies: list and details on one page, the "First Agency Admin" card, the suspension reason typed in the page | 22 | The agency keeps its own page and the reason dialog of P3.3 (behaviour and e2e tests unchanged) | No phase yet |
| Member limit per agency | 22 | Should item | Phase 9 (FR-ADM-09) |
| Staff: invitations and accounts in one table | 23 | Two tables, as built in P3.3 | No phase yet |
| Reference data: drawn amenity icons | 24 | The icon key is shown as text; no SVG icon set is chosen yet | No phase yet (with the icon set) |
| Catalog themes tab in Reference data | 24 | Should item | Phase 9 (FR-CAT-09) |
| Currencies: the "Shown to users" checkbox and the rate form under the table | 25 | Enable / Disable buttons and the Rates panel of P3.3 stay (behaviour unchanged) | No phase yet |

Native controls seen in the D4 and P8.3 reviews, not reference elements: a date field can show Eastern Arabic digits, on an Arabic page and, on the development machine, on an English one too (the browser decides, and a `lang` on the field does not change it), and the file picker's "Choose File / No file chosen" follows the browser's language. Both stay until those fields get their own controls; no phase yet.
