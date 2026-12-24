# Test matrix (P8.3)

What was run on 23 and 24 December 2026, on a local machine (Windows 11, Docker), on the branch `phase-8`. The final
code of the apps is `4156982`; after it only one expectation of an e2e test changed (`62cbb1a`). Each run names the commit it
ran on.
**Only a check that really ran has a result.** An empty cell, or "Not run", means that nobody checked it yet; it
says nothing about whether it works.

## Runs

| Command | What | Commit | Result |
| --- | --- | --- | --- |
| `pnpm test` | API and PDF worker on real PostgreSQL and Redis containers, and the unit tests | `4156982` | 1,998 passed, none failed: API 1,541, UI 321, PDF worker 66, contracts 62, i18n 8 |
| `pnpm e2e` | Both apps through Caddy, in Chromium | `62cbb1a` | 132 passed, none failed (16.2 minutes) |
| `pnpm --filter @reih/e2e browsers` | Log in, the map and the project card in Firefox and WebKit | `4d24432` | 9 passed, 1 left out (the background of the map in WebKit, below) |
| `playwright.screens.config.ts`, `keyboard` | The keyboard walkthrough, below | `4d24432` | No finding |

## Requirements

The numbers are the test titles in the code that have the ID: a title with two IDs counts under both, and a test that
runs once for each language, role or value counts once, so a run lists more tests than these. "Pass" means that all of them
passed in the runs above. The functional requirements and the business rules:

| ID | Requirement | API | Unit | PDF worker | e2e | Result |
| --- | --- | --- | --- | --- | --- | --- |
| FR-ACC-01 | Activate account by invitation | 13 | 5 | — | 3 | Pass |
| FR-ACC-02 | Log in and log out, session timeout, account lockout | 11 | 8 | — | 3 | Pass |
| FR-ACC-03 | Password reset and password change | 10 | 3 | — | 2 | Pass |
| FR-ACC-04 | Enforce four roles on the server | 17 | 6 | — | 2 | Pass |
| FR-ACC-05 | Manage profile | 9 | 2 | — | 1 | Pass |
| FR-ACC-06 | Choose language and display currency, Arabic until chosen otherwise | 5 | 3 | — | 4 | Pass |
| FR-AGY-01 | Manage agency branding | 15 | 10 | 2 | 2 | Pass |
| FR-AGY-02 | Invite members, resend or cancel invitations | 11 | 1 | — | 1 | Pass |
| FR-AGY-03 | See members and pending invitations | 3 | — | — | 1 | Pass |
| FR-AGY-04 | Change member role, deactivate or reactivate member | 14 | 4 | — | 1 | Pass |
| FR-MAP-01 | Interactive map of Syria, opening on Damascus, with zoom and pan | — | 2 | — | 1 | Pass |
| FR-MAP-02 | Project markers, distinct marker for upcoming projects | 2 | 1 | — | 3 | Pass |
| FR-MAP-03 | Marker clusters with counts | — | 3 | — | 1 | Pass |
| FR-MAP-04 | Load only visible projects that match the filters | 2 | 5 | — | 2 | Pass |
| FR-MAP-05 | Results list beside the map | | | | | Not built (Phase 9) |
| FR-MAP-06 | Keep map state in the page address | | | | | Not built (Phase 9) |
| FR-FLT-01 | Search names with suggestions | 6 | 1 | — | 3 | Pass |
| FR-FLT-02 | Location filter | 5 | 5 | — | 2 | Pass |
| FR-FLT-03 | Developer filter | 3 | 2 | — | 1 | Pass |
| FR-FLT-04 | Price filter | 4 | 7 | — | 1 | Pass |
| FR-FLT-05 | Handover filter | 1 | 4 | — | 1 | Pass |
| FR-FLT-06 | Stage filter | 1 | 3 | — | 1 | Pass |
| FR-FLT-07 | Unit filters: property type, layout, size | 6 | 5 | — | 1 | Pass |
| FR-FLT-08 | More filters: ownership, furnishing, levels, price per area, down payment | | | | | Not built (Phase 9) |
| FR-FLT-09 | Active filter counts, remove one or clear all | 2 | 5 | — | 1 | Pass |
| FR-PRJ-01 | Project card: gallery, header, description, close | 4 | — | — | 2 | Pass |
| FR-PRJ-02 | Information tab | 4 | 3 | — | 1 | Pass |
| FR-PRJ-03 | Last verification and "Stale data" badge | 2 | 1 | — | 3 | Pass |
| FR-PRJ-04 | Amenities tab | 1 | — | — | 1 | Pass |
| FR-PRJ-05 | Payment Plans tab | 2 | 1 | — | 1 | Pass |
| FR-PRJ-06 | Documents & Videos tab | 3 | 1 | — | 3 | Pass |
| FR-PRJ-07 | Seller tab with numbers hidden | 2 | 2 | — | 1 | Pass |
| FR-PRJ-08 | "Add to catalog" and "Full units list" actions | 2 | 1 | — | 2 | Pass |
| FR-PRJ-09 | Expected launch date and "Preliminary" label | 2 | 2 | 2 | 3 | Pass |
| FR-UNT-01 | Units tab grouped by layout | 2 | 1 | — | 1 | Pass |
| FR-UNT-02 | Unit card | 6 | 1 | — | 1 | Pass |
| FR-UNT-03 | Full units list: sort, filter, floor order | 12 | 3 | — | 1 | Pass |
| FR-UNT-04 | Unit card actions: "Add to catalog" and "Contact" | 1 | 1 | — | 3 | Pass |
| FR-UNT-05 | Unit price history | | | | | Not built (Phase 9) |
| FR-CNT-01 | Reveal sales contact, with logging | 8 | 2 | — | 2 | Pass |
| FR-CNT-02 | Daily reveal limit | | | | | Not built (Phase 9) |
| FR-CNT-03 | Call, open WhatsApp or copy after a reveal | 1 | 1 | — | 2 | Pass |
| FR-CAT-01 | Create catalog, add projects and units | 3 | 10 | — | 3 | Pass |
| FR-CAT-02 | Edit catalog items: remove, reorder, payment plan, notes | 7 | 12 | 1 | 1 | Pass |
| FR-CAT-03 | Catalog settings | 2 | 4 | 2 | 1 | Pass |
| FR-CAT-04 | Generate branded A4 PDF | 5 | 3 | 15 | 3 | Pass |
| FR-CAT-05 | Background generation with status and retry | 7 | 18 | 14 | 2 | Pass |
| FR-CAT-06 | Frozen catalog versions | 3 | 3 | 6 | 2 | Pass |
| FR-CAT-07 | Catalog library | 3 | 9 | — | 6 | Pass |
| FR-CAT-08 | Presentation mode | | | | | Not built (Phase 9) |
| FR-CAT-09 | Catalog color themes | | | | | Not built (Phase 9) |
| FR-FAV-01 | Favorites: projects, units, developers | | | | | Not built (Phase 9) |
| FR-LOC-01 | Prices in SYP, converted display beside SYP | 5 | 6 | — | 4 | Pass |
| FR-LOC-02 | Areas and price per area in m² only | 1 | 4 | — | 3 | Pass |
| FR-LOC-03 | Arabic and English names, with fallback | 4 | 11 | — | 4 | Pass |
| FR-LOC-04 | Syria as the only market, every area keeps its country | 5 | 7 | — | 1 | Pass |
| FR-DAT-01 | Manage developers | 19 | 6 | — | 4 | Pass |
| FR-DAT-02 | Manage sales contacts | 17 | 11 | — | 1 | Pass |
| FR-DAT-03 | Manage governorates and districts | 14 | 8 | — | 2 | Pass |
| FR-DAT-04 | Create and edit projects | 18 | 10 | — | 8 | Pass |
| FR-DAT-05 | Publish only complete projects | 12 | 15 | — | 3 | Pass |
| FR-DAT-06 | Upload media and documents with source and license note | 10 | 16 | — | 2 | Pass |
| FR-DAT-07 | Manage payment plans | 16 | 12 | — | 2 | Pass |
| FR-DAT-08 | Manage units | 13 | 13 | — | 2 | Pass |
| FR-DAT-09 | Permanent unit price and status history | 12 | 6 | — | 2 | Pass |
| FR-DAT-10 | Verify project, "Needs verification" list | 6 | 7 | — | 2 | Pass |
| FR-DAT-11 | Upload district boundary as GeoJSON | | | | | Not built (Phase 9) |
| FR-DAT-12 | Import units from CSV or XLSX | | | | | Not built (Phase 9) |
| FR-ADM-01 | Manage agencies, first Agency Admin invitation | 11 | 1 | — | 1 | Pass |
| FR-ADM-02 | Suspend or reactivate agency | 5 | 3 | — | 1 | Pass |
| FR-ADM-03 | Manage staff accounts and invitations | 15 | 9 | — | — | Pass |
| FR-ADM-04 | Manage reference data | 19 | 4 | — | 3 | Pass |
| FR-ADM-05 | Display currencies and dated exchange rates | 12 | 4 | 3 | 3 | Pass |
| FR-ADM-06 | Settings: stale threshold, invitation validity, reveal limit | 7 | — | — | 1 | Pass |
| FR-ADM-07 | Review reveal log | | | | | Not built (Phase 9) |
| FR-ADM-08 | Audit log of administrative actions | | | | | Not built (Phase 9) |
| FR-ADM-09 | Member limit per agency | | | | | Not built (Phase 9) |
| FR-ADM-10 | Operations Dashboard overview | | | | | Not built (Phase 9) |
| BR-01 | Price and status belong to the unit | 1 | — | — | — | Pass |
| BR-02 | A payment plan totals 100% | 10 | 13 | — | 2 | Pass |
| BR-03 | SYP stored and always shown | 2 | 20 | 4 | 3 | Pass |
| BR-04 | Square metres only | 3 | 6 | 1 | 1 | Pass |
| BR-05 | Expected and actual handover are separate | 3 | 3 | — | — | Pass |
| BR-06 | Upcoming is Preliminary everywhere | 4 | 3 | 2 | 6 | Pass |
| BR-07 | Last verification shown, stale marked | 2 | 3 | — | 2 | Pass |
| BR-08 | Brokers see published projects only | 12 | — | — | 2 | Pass |
| BR-09 | One available unit matches all unit filters | 3 | 1 | — | — | Pass |
| BR-10 | Reveal: active agencies, one at a time, logged | 3 | 4 | — | 2 | Pass |
| BR-11 | A generated catalog never changes | 3 | — | 1 | 2 | Pass |
| BR-12 | Catalogs are private to their owner | 1 | 1 | — | 1 | Pass |
| BR-13 | A suspended agency cannot log in | 6 | 1 | — | — | Pass |
| BR-14 | Files need a source and a license | 6 | 4 | — | 3 | Pass |
| BR-15 | Nothing copied from other platforms | 1 | — | — | — | Pass |
| BR-16 | Unit history is append-only | 6 | 1 | — | 2 | Pass |

Non-functional requirements, with the check that the SRS asks for:

| ID | What ran | Result | Not checked yet |
| --- | --- | --- | --- |
| NFR-01 to NFR-05 | | | On the target server (P8.2) |
| NFR-06 | Review of every screen and of one catalog PDF in both languages; the tests named with the ID | Done, with the fixes of docs/decisions.md, 2026-12-23 | The owner's own look at the pictures |
| NFR-07 | The table of browsers below | Partly | See below |
| NFR-08 | [security.md](security.md) and the tests it names | Done locally; the server list is open | Its server list |
| NFR-09 | Every endpoint with every role, no session, no CSRF token and another owner ([security-endpoints.md](security-endpoints.md)) | Done | |
| NFR-10 | gitleaks over the full history, `.env.example` | Done | |
| NFR-11 | The personal data that is stored, the log | Open until P10.2 | Removing records older than 12 months (P10.2) |
| NFR-12 | Every screen with the API blocked, each list alone, the images; both languages | Pass | Backup and the restore test |
| NFR-13 | Lint with the layer rules, typecheck, the tests above | Pass | |
| NFR-14 | axe on 65 states in each language, the title of every page, the keyboard walkthrough | Pass | A screen reader |
| NFR-15 | | | |
| NFR-16 | | | No server yet |
| NFR-17 | Loading, empty and error states (with NFR-12); the broker flow of `catalog-builder.spec.ts` | Pass | The usability test with 3 participants |

## Browsers and devices (NFR-07)

"Pass" is for log in, the map and the project card, in Arabic and in English.

| | Desktop 1280 px | Tablet 768 px | Phone 390 px (map and card) |
| --- | --- | --- | --- |
| Chromium of Playwright 1.64.1 | Pass, and every other screen (`pnpm e2e`) | | Pass |
| Firefox 157 | Pass | Pass | Pass |
| WebKit 27.2, the engine of Safari, on Windows | Pass, but **the streets of the map are not seen** | The same | Pass; the picture shows the card only, so the streets were not looked at |
| Chrome, the latest two versions | | | |
| Edge, the latest two versions | | | |
| Firefox, the version before | | | |
| Safari on a Mac, an iPad or an iPhone | | | |

Playwright's browsers are not the browsers that people install: they show a problem early, and do not replace the rows
that are empty. The map in WebKit is an open item (docs/decisions.md, item 17): it is drawn and not shown, only
there, and the cause is not known.

## Accessibility (NFR-14)

axe-core 4.14.1, rules of WCAG 2.1 A and AA, `apps/e2e/tests/accessibility.spec.ts`:

| | States checked | Rules broken | Elements |
| --- | --- | --- | --- |
| Before the fixes (23 December) | 118 (59 in each language) | 1 (`label-content-name-mismatch`) | 2 |
| On the final code (24 December) | 130 (65 in each language) | 0 | 0 |

A contrast that axe could not measure fails the test too. Symbols alone (✕, −, ▲) and the credits of the map are left
out of that rule.

### Keyboard walkthrough

`apps/e2e/screens/keyboard.spec.ts`, 23 December 2026, on the temporary database `reih_scan`, in Chromium, in Arabic
and in English: 48 walks. On each, Tab reaches every control, each with a visible focus ring; a dialog or a filter
opened with Enter keeps Tab and Shift+Tab inside, Esc closes it and the focus goes back to what opened it; tab lists
move with the arrow of the reading direction. **No finding.**

| Screens walked | NFR-14 names it |
| --- | --- |
| Log in, both apps | Yes |
| Map: search, three filters, the project card and its six tabs, the full units list | Yes |
| Catalog library and catalog builder, with their dialogs | Yes |
| Agency settings: branding, members, invitations | |
| Operations: developers, a developer, the five tabs of a project, needs verification, with their dialogs | |
| Staff, with "Change role" | |

Not walked: activation, forgot and reset password, the profile, the sales contacts, the areas, the new project, the
agencies, the reference data and the currencies.
