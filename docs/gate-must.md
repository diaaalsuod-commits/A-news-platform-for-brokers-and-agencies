# Gate: the Must requirements (P8.4)

Written on 2026-12-24 from docs/srs.md (v4.0), for decision D-01: no Should requirement starts before every Must passes.
Nothing was run again for this file. The results are those of the last full runs, on a local machine (Windows 11, Docker):

| Command | Commit | Result |
| --- | --- | --- |
| `pnpm test` | `4156982` | 1,998 of 1,998 passed |
| `pnpm e2e` | `62cbb1a` | 132 of 132 passed |

After `4156982` only one expectation of an e2e test changed (`62cbb1a`); the code of the apps is the same. CI on GitHub
is red since 2026-12-15 (docs/decisions.md, 2026-12-24), so no result here comes from GitHub.

## Must requirements without a test

None. Each of the 64 has at least one test that checks its acceptance criterion.

## Two criteria with a time

FR-MAP-04 and FR-FLT-01 ask for the time of NFR-01 (1 s) and NFR-02 (500 ms). **No test of the two suites measures it.** It was
measured once, on the development machine, on 2026-12-06: 157 ms for the whole map and 36 ms for the search, at the 95th
percentile, with 5,030 projects and one virtual user. That was before the change to the Syrian market and to the
layers. They count as passed here for what they do and for that local measurement; the measurement that the SRS asks for, on
the target server, is P8.2 in Phase 10. If it fails there, these two go back to "not passed".

## Must requirements

The table names the tests that check the criterion itself; docs/test-matrix.md counts all the tests of each ID.

| ID | Acceptance criterion | Test file and test name | Result | Note |
| --- | --- | --- | --- | --- |
| FR-ACC-01 | An expired, cancelled, or used link is refused with a clear message; the accepted terms version and time are stored. | `apps/api/tests/feature/auth/account.e2e.test.ts`: "FR-ACC-01 an expired link is refused with a clear message"<br>`apps/api/tests/feature/auth/account.e2e.test.ts`: "FR-ACC-01 a cancelled link is refused with a clear message"<br>`apps/api/tests/feature/auth/account.e2e.test.ts`: "FR-ACC-01 a used link is refused with a clear message"<br>`apps/api/tests/feature/auth/account.e2e.test.ts`: "FR-ACC-01 activation stores the accepted terms version and time, and the user can log in" | Pass |  |
| FR-ACC-02 | Logging out ends the session on the server; the login error does not reveal whether the email exists. | `apps/api/tests/feature/auth/auth.e2e.test.ts`: "FR-ACC-02 logout ends the session on the server"<br>`apps/api/tests/feature/auth/auth.e2e.test.ts`: "FR-ACC-02 the login error does not reveal whether the email exists" | Pass |  |
| FR-ACC-03 | The reset form answers the same way for known and unknown emails; a used link fails. | `apps/api/tests/feature/auth/account.e2e.test.ts`: "FR-ACC-03 the reset form answers the same way for known and unknown emails"<br>`apps/api/tests/feature/auth/account.e2e.test.ts`: "FR-ACC-03 a used link fails" | Pass |  |
| FR-ACC-04 | A request outside the user's role returns 403 and is logged. | `apps/api/tests/feature/auth/auth.e2e.test.ts`: "FR-ACC-04 a wrong role gets 403 and it is logged with user, role and route"<br>`apps/api/tests/feature/middleware/endpoints.e2e.test.ts`: "NFR-09 every role outside the list gets 403, and no session gets 401" | Pass |  |
| FR-ACC-05 | A changed mobile number appears in the next generated catalog. | `apps/e2e/tests/catalog-branding.spec.ts`: "FR-CAT-04 FR-ADM-05 FR-ACC-05 FR-AGY-01 BR-11 a two-project Arabic catalog in EUR: right to left, the new branding and mobile number, the rate used; after one more change version 1 is unchanged" | Pass |  |
| FR-ACC-06 | Choosing Arabic switches the whole interface to right to left; the choices survive logout. | `apps/e2e/tests/account.spec.ts`: "FR-ACC-01 FR-ACC-02 FR-ACC-06 activate, log in, switch to Arabic, log out, and Arabic stays"<br>`apps/api/tests/feature/auth/account.e2e.test.ts`: "FR-ACC-06 the choices are saved and survive logout" | Pass |  |
| FR-AGY-01 | A catalog generated after the change uses the new branding; earlier PDFs do not change. | `apps/e2e/tests/catalog-branding.spec.ts`: "FR-CAT-04 FR-ADM-05 FR-ACC-05 FR-AGY-01 BR-11 a two-project Arabic catalog in EUR: right to left, the new branding and mobile number, the rate used; after one more change version 1 is unchanged" | Pass |  |
| FR-AGY-02 | Inviting an email that is already active in another agency is refused. | `apps/api/tests/feature/agency/agency-members.e2e.test.ts`: "FR-AGY-02 inviting an email that is already active in another agency is refused" | Pass |  |
| FR-AGY-03 | The list contains only members of the admin's own agency. | `apps/api/tests/feature/agency/agency-members.e2e.test.ts`: "FR-AGY-03 the list contains only members of the admin's own agency" | Pass |  |
| FR-AGY-04 | A deactivated member's sessions end immediately. | `apps/api/tests/feature/agency/agency-members.e2e.test.ts`: "FR-AGY-04 a deactivated member's sessions end immediately" | Pass |  |
| FR-MAP-01 | The map opens with base tiles and the markers of the visible area. | `apps/e2e/tests/map-explorer.spec.ts`: "FR-MAP-01 the broker's home is the map, on Damascus, with its credits and its worker served"<br>`apps/e2e/tests/security-headers.spec.ts`: "NFR-08 the real map style draws under the policy, and nothing is refused"<br>`apps/e2e/tests/map-explorer.spec.ts`: "FR-MAP-02 FR-MAP-04 BR-06 the projects in the box are pins; an upcoming one is the Preliminary diamond" | Pass | The tests wait for a tile to arrive, not for it to be seen. No test zooms with the buttons or by touch. In WebKit on Windows the streets are not seen (open item 17). |
| FR-MAP-02 | Selecting a marker opens the matching project; draft projects never appear. | `apps/e2e/tests/map-explorer.spec.ts`: "FR-MAP-02 BR-06 change H a pin opens the panel with its name; Close gives the focus back to the pin, same view"<br>`apps/api/tests/feature/explore/explore.e2e.test.ts`: "BR-08 drafts and archived projects never appear in the map, the count or search" | Pass |  |
| FR-MAP-03 | A cluster's count equals the matching projects inside it, and no project appears twice. | `apps/e2e/tests/map-explorer.spec.ts`: "FR-MAP-03 change G clusters and pins add up to the total; a cluster click zooms; the same spot stays a cluster at the deepest zoom"<br>`packages/ui/src/view-models/marker-model.test.ts`: "FR-MAP-03 one marker per cluster and per project, even when two tiles return the same one" | Pass |  |
| FR-MAP-04 | After a pan, the markers of the new area appear within the time in NFR-01. | `apps/e2e/tests/map-explorer.spec.ts`: "FR-MAP-04 dragging the live map loads the projects of the new view, with no reload" | Pass | **Time**: see "Two criteria with a time". |
| FR-FLT-01 | Partial, case-insensitive matches are suggested within the time in NFR-02. | `apps/api/tests/feature/content/project-read-model-explore.e2e.test.ts`: "FR-FLT-01 partial, case-insensitive matches in English and Arabic, with names that start with it first"<br>`apps/e2e/tests/map-explorer.spec.ts`: "FR-FLT-01 the same project is suggested for an all-lowercase and an all-uppercase query" | Pass | **Time**: see "Two criteria with a time". Arabic letters are compared one by one: «المزه» does not find «المزة» (known limit, decisions.md, 2026-12-06). |
| FR-FLT-02 | Selecting Damascus lists only Damascus districts. | `apps/e2e/tests/map-explorer.spec.ts`: "FR-FLT-02 selecting Damascus in the location filter lists only the districts of Damascus" | Pass |  |
| FR-FLT-03 | Only projects of the selected developers remain. | `apps/api/tests/feature/content/project-read-model-explore.e2e.test.ts`: "FR-FLT-03 only projects of the selected developers remain" | Pass |  |
| FR-FLT-04 | A project remains when at least one available unit is in the range (BR-09). | `apps/api/tests/feature/content/project-read-model-explore.e2e.test.ts`: "FR-FLT-04 a price range keeps projects with an available unit inside it, bounds exact" | Pass |  |
| FR-FLT-05 | Only projects whose expected handover is in the range remain; "Ready" keeps only ready projects. | `apps/api/tests/feature/content/project-read-model-explore.e2e.test.ts`: "FR-FLT-05 handover: a range, Ready, or both (OR); only the expected handover counts (BR-05)" | Pass |  |
| FR-FLT-06 | Choosing "Upcoming" shows only upcoming projects. | `apps/api/tests/feature/content/project-read-model-explore.e2e.test.ts`: "FR-FLT-06 choosing Upcoming shows only upcoming projects" | Pass |  |
| FR-FLT-07 | A project remains when at least one available unit matches all unit filters (BR-09). | `apps/api/tests/feature/content/project-read-model-explore.e2e.test.ts`: "FR-FLT-07 unit filters: property type, layout and internal area" | Pass |  |
| FR-FLT-09 | "Clear all" brings back every project of the visible area. | `apps/e2e/tests/map-explorer.spec.ts`: "FR-FLT-02 FR-FLT-03 FR-FLT-04 FR-FLT-05 FR-FLT-06 FR-FLT-07 FR-FLT-09 chips, tags, Show N projects, the count and Clear all" | Pass |  |
| FR-PRJ-01 | Closing the card returns to the same map view. | `apps/e2e/tests/project-card.spec.ts`: "NFR-07 FR-PRJ-01 on a phone: the bottom card, then the whole card full screen; ✕ goes back to the map"<br>`apps/e2e/tests/map-explorer.spec.ts`: "FR-MAP-02 BR-06 change H a pin opens the panel with its name; Close gives the focus back to the pin, same view" | Pass | The first is on a phone, the second on a desktop. |
| FR-PRJ-02 | Prices follow the user's currency, and areas are in m². | `apps/e2e/tests/project-card.spec.ts`: "FR-LOC-01 FR-LOC-02 BR-03 EUR: the SYP price beside each converted one, with the rate and its date"<br>`apps/api/tests/feature/projects/project-query.e2e.test.ts`: "FR-PRJ-01 FR-PRJ-02 shows the project, its ranges and its available units" | Pass |  |
| FR-PRJ-03 | A project verified 20 days ago shows the badge. | `apps/api/tests/feature/projects/project-query.e2e.test.ts`: "FR-PRJ-03 BR-07 FR-ADM-06 the badge follows the age and the current threshold" | Pass |  |
| FR-PRJ-04 | Only amenities linked to the project appear. | `apps/api/tests/feature/projects/project-query.e2e.test.ts`: "FR-PRJ-04 lists only linked amenities under their categories, one deactivated later too" | Pass |  |
| FR-PRJ-05 | Every plan shown totals 100% (BR-02). | `apps/api/tests/feature/projects/project-query.e2e.test.ts`: "FR-PRJ-05 BR-02 shows every plan, the default first, each totalling 100%" | Pass |  |
| FR-PRJ-06 | Only files with a recorded license are listed (BR-14). | `apps/api/tests/feature/projects/project-query.e2e.test.ts`: "FR-PRJ-06 BR-14 lists licensed files only, each with links that work" | Pass |  |
| FR-PRJ-07 | The tab's data contains no phone number before a reveal. | `apps/api/tests/feature/projects/project-query.e2e.test.ts`: "FR-PRJ-07 FR-DAT-02 the seller is the developer and the active assigned contacts, with no number" | Pass |  |
| FR-PRJ-08 | "Add to catalog" adds the project to the catalog the broker chooses. | `apps/api/tests/feature/catalog/catalog.e2e.test.ts`: "FR-PRJ-08 "Add to catalog" adds the project to the catalog the broker chooses"<br>`apps/e2e/tests/catalog-builder.spec.ts`: "FR-PRJ-08 FR-PRJ-09 BR-06 FR-CAT-05 the card adds the project; upcoming is Preliminary in the builder and the PDF; leaving the page does not stop the generation" | Pass |  |
| FR-PRJ-09 | Every upcoming project carries the label (BR-06). | `apps/e2e/tests/project-flow.spec.ts`: "FR-PRJ-09 BR-06 an upcoming project is Preliminary on the card, the units list and the unit card"<br>`apps/pdf-worker/test/render.e2e.test.ts`: "BR-06 FR-PRJ-09 the upcoming project carries Preliminary in the PDF" | Pass | The card, then the catalog. |
| FR-UNT-01 | Counts and lowest prices use available units only. | `apps/api/tests/feature/content/project-read-model-card.e2e.test.ts`: "FR-PRJ-02 FR-UNT-01 prices and lowest prices come from available units only" | Pass |  |
| FR-UNT-02 | The SYP price always appears next to a converted price (BR-03). | `apps/e2e/tests/project-flow.spec.ts`: "FR-ADM-05 FR-LOC-01 BR-03 a new rate applies at once, in the panel, the units and the unit card"<br>`apps/api/tests/feature/projects/project-query.e2e.test.ts`: "FR-UNT-02 the unit card shows every field, with the floor plan and the first image" | Pass |  |
| FR-UNT-03 | Sorting by floor puts basement and ground floors first. | `apps/api/tests/feature/content/project-read-model-card.e2e.test.ts`: "FR-UNT-03 sorts floors B2, B1, G, M, 1, 2, 10, with no floor last in both directions"<br>`apps/e2e/tests/project-flow.spec.ts`: "FR-PRJ-08 FR-UNT-03 the full list: floors from B up, sort, order, status and pages; a unit beside it" | Pass |  |
| FR-UNT-04 | The added unit appears in the catalog under its project. | `apps/api/tests/feature/catalog/catalog.e2e.test.ts`: "FR-CAT-01 FR-PRJ-08 FR-UNT-04 an added unit appears under its project, with the counter"<br>`apps/e2e/tests/catalog-builder.spec.ts`: "NFR-17 FR-CAT-01 FR-UNT-04 FR-CAT-04 FR-CAT-06 search, open a project, add two units, generate an Arabic catalog, download it; a later price change leaves it as it was" | Pass |  |
| FR-CNT-01 | No list or card response contains a phone number before a reveal. | `apps/api/tests/feature/contacts/contact-numbers-guard.e2e.test.ts`: "FR-CNT-01 no body carries a phone, WhatsApp or email of any sales contact"<br>`apps/e2e/tests/project-flow.spec.ts`: "FR-MAP-02 FR-PRJ-04 FR-PRJ-05 FR-PRJ-06 FR-PRJ-07 FR-UNT-01 FR-UNT-02 FR-UNT-04 FR-CNT-01 FR-CNT-03 from the pin to the revealed number and back (en, then ar)" | Pass |  |
| FR-CNT-03 | The call and WhatsApp actions use the revealed number. | `apps/e2e/tests/project-flow.spec.ts`: "FR-MAP-02 FR-PRJ-04 FR-PRJ-05 FR-PRJ-06 FR-PRJ-07 FR-UNT-01 FR-UNT-02 FR-UNT-04 FR-CNT-01 FR-CNT-03 from the pin to the revealed number and back (en, then ar)" | Pass | The links and the copied text are checked; no call is made and WhatsApp is not opened. |
| FR-CAT-01 | An added unit appears under its project in the catalog. | `apps/api/tests/feature/catalog/catalog.e2e.test.ts`: "FR-CAT-01 FR-PRJ-08 FR-UNT-04 an added unit appears under its project, with the counter" | Pass |  |
| FR-CAT-02 | Internal notes never appear in the PDF. | `apps/e2e/tests/catalog-builder.spec.ts`: "FR-UNT-04 FR-CAT-01 FR-CAT-02 FR-CAT-03 from the full units list; reorder by drag and by keyboard; plan; an internal note and a hidden section are absent from the PDF"<br>`apps/api/tests/unit/catalog/snapshot.policy.test.ts`: "FR-CAT-02 an internal note never enters the snapshot; a client note does" | Pass |  |
| FR-CAT-03 | A hidden section is absent from the PDF. | `apps/pdf-worker/test/render.e2e.test.ts`: "FR-CAT-03 a hidden section is absent from the PDF"<br>`apps/e2e/tests/catalog-builder.spec.ts`: "FR-UNT-04 FR-CAT-01 FR-CAT-02 FR-CAT-03 from the full units list; reorder by drag and by keyboard; plan; an internal note and a hidden section are absent from the PDF" | Pass |  |
| FR-CAT-04 | A two-project Arabic catalog renders right to left with correct Arabic text. | `apps/pdf-worker/test/render.e2e.test.ts`: "FR-CAT-04 NFR-06 a two-project Arabic catalog renders right to left with correct Arabic text"<br>`apps/e2e/tests/catalog-branding.spec.ts`: "FR-CAT-04 FR-ADM-05 FR-ACC-05 FR-AGY-01 BR-11 a two-project Arabic catalog in EUR: right to left, the new branding and mobile number, the rate used; after one more change version 1 is unchanged" | Pass |  |
| FR-CAT-05 | Leaving the page does not stop the generation. | `apps/e2e/tests/catalog-builder.spec.ts`: "FR-PRJ-08 FR-PRJ-09 BR-06 FR-CAT-05 the card adds the project; upcoming is Preliminary in the builder and the PDF; leaving the page does not stop the generation" | Pass | Open item 23: a missing browser is recorded as STALLED and is not tried again. |
| FR-CAT-06 | A price changed after generation does not change the existing PDF. | `apps/e2e/tests/catalog-builder.spec.ts`: "NFR-17 FR-CAT-01 FR-UNT-04 FR-CAT-04 FR-CAT-06 search, open a project, add two units, generate an Arabic catalog, download it; a later price change leaves it as it was"<br>`apps/api/tests/feature/catalog/catalog.e2e.test.ts`: "FR-CAT-06 BR-11 a price changed after generation does not change the stored snapshot" | Pass |  |
| FR-CAT-07 | Another user cannot see or open the catalog (BR-12). | `apps/api/tests/feature/catalog/catalog.e2e.test.ts`: "BR-12 FR-CAT-07 another user cannot see or open the catalog: 404 on every route"<br>`apps/e2e/tests/catalog-library.spec.ts`: "FR-CAT-07 BR-12 another user (same agency, then another agency) can neither see nor open the catalog" | Pass |  |
| FR-LOC-01 | A converted price shows the SYP price and the date of the rate. | `apps/e2e/tests/project-card.spec.ts`: "FR-LOC-01 FR-LOC-02 BR-03 EUR: the SYP price beside each converted one, with the rate and its date"<br>`apps/api/tests/feature/projects/project-query.e2e.test.ts`: "FR-LOC-01 BR-03 a EUR user sees the latest rate with its date, next to the SYP price" | Pass |  |
| FR-LOC-02 | Every area and price per area on the screens and in catalogs is in m². | `apps/api/tests/feature/projects/project-query.e2e.test.ts`: "FR-LOC-02 BR-04 areas are always m², and prices per area per m², whatever unit the query names"<br>`apps/e2e/tests/project-flow.spec.ts`: "FR-LOC-02 BR-04 areas are in m², in the unit card and the list"<br>`apps/pdf-worker/test/format.test.ts`: "BR-04 areas are always in m², with decimals when needed" | Pass |  |
| FR-LOC-03 | In the Arabic interface, the Arabic name appears when it exists. | `packages/ui/src/content-helpers.test.ts`: "FR-LOC-03 in the Arabic interface the Arabic name appears when it exists"<br>`apps/api/tests/feature/projects/project-query.e2e.test.ts`: "FR-LOC-03 names follow the language, and a missing one falls back to the other" | Pass |  |
| FR-LOC-04 | Every area belongs to Syria. | `apps/api/tests/feature/content/content-areas.e2e.test.ts`: "FR-LOC-04 every area has country_code SY, set by the server" | Pass | Inside Syria is checked with a box, not with the border. |
| FR-DAT-01 | An archived developer's projects cannot be published. | `apps/api/tests/feature/content/content-publish.e2e.test.ts`: "FR-DAT-01 FR-DAT-05 an archived developer's project cannot be published" | Pass |  |
| FR-DAT-02 | An inactive contact never appears in the Seller tab. | `apps/api/tests/feature/content/content-sales-contacts.e2e.test.ts`: "FR-DAT-02 an inactive contact never appears in listForProject"<br>`apps/api/tests/feature/projects/project-query.e2e.test.ts`: "FR-PRJ-07 FR-DAT-02 the seller is the developer and the active assigned contacts, with no number" | Pass |  |
| FR-DAT-03 | A district must belong to a governorate. | `apps/api/tests/feature/content/content-areas.e2e.test.ts`: "FR-DAT-03 a district must belong to a governorate" | Pass |  |
| FR-DAT-04 | A new project starts as a draft. | `apps/api/tests/feature/content/content-projects.e2e.test.ts`: "FR-DAT-04 a new project starts as a draft, with every field stored" | Pass |  |
| FR-DAT-05 | Publishing a project without a verification date is refused, and the missing item is named. | `apps/api/tests/feature/content/content-publish.e2e.test.ts`: "FR-DAT-05 publishing a project without a verification date is refused, and the item is named" | Pass |  |
| FR-DAT-06 | A file without a license note cannot be saved. | `apps/api/tests/feature/content/content-media.e2e.test.ts`: "FR-DAT-06 BR-14 a file without a source or a license note is refused, and nothing stays on disk" | Pass |  |
| FR-DAT-07 | A plan whose percentages do not total 100% cannot be saved. | `apps/api/tests/feature/content/content-payment-plans.e2e.test.ts`: "FR-DAT-07 BR-02 a plan totalling 99.99% is refused and nothing is stored" | Pass |  |
| FR-DAT-08 | A unit number is unique within its project. | `apps/api/tests/feature/content/content-units.e2e.test.ts`: "FR-DAT-08 a duplicate unit number is refused (409 UNIT_NUMBER_TAKEN)" | Pass |  |
| FR-DAT-09 | One price change adds exactly one history record. | `apps/api/tests/feature/content/content-units.e2e.test.ts`: "FR-DAT-09 one price change through the API adds exactly one history row" | Pass |  |
| FR-DAT-10 | Verifying a project updates its last-verified date at once. | `apps/api/tests/feature/content/content-publish.e2e.test.ts`: "FR-DAT-10 verifying a project updates its last-verified date at once" | Pass |  |
| FR-ADM-01 | The first Agency Admin receives an invitation email. | `apps/api/tests/feature/admin/admin-agencies.e2e.test.ts`: "FR-ADM-01 the first Agency Admin receives an invitation email" | Pass |  |
| FR-ADM-02 | A suspension without a reason is refused. | `apps/api/tests/feature/admin/admin-agencies.e2e.test.ts`: "FR-ADM-02 a suspension without a reason is refused" | Pass |  |
| FR-ADM-03 | Deactivating the last active Platform Admin is refused. | `apps/api/tests/feature/admin/admin-staff.e2e.test.ts`: "FR-ADM-03 deactivating the last active Platform Admin is refused" | Pass |  |
| FR-ADM-04 | A deactivated amenity no longer appears in new selections. | `apps/api/tests/feature/admin/admin-reference.e2e.test.ts`: "FR-ADM-04 a deactivated amenity no longer appears in new selections" | Pass |  |
| FR-ADM-05 | A newly entered rate applies to conversions at once. | `apps/api/tests/feature/admin/admin-currencies-settings.e2e.test.ts`: "FR-ADM-05 a newly entered rate applies to conversions at once"<br>`apps/e2e/tests/project-flow.spec.ts`: "FR-ADM-05 FR-LOC-01 BR-03 a new rate applies at once, in the panel, the units and the unit card" | Pass |  |
| FR-ADM-06 | A changed threshold updates the stale badges at once. | `apps/api/tests/feature/admin/admin-currencies-settings.e2e.test.ts`: "FR-ADM-06 a changed threshold applies at once, and the reveal limit is stored"<br>`apps/e2e/tests/project-flow.spec.ts`: "FR-PRJ-03 FR-ADM-06 BR-07 a project verified 20 days ago is stale; a new threshold applies at once" | Pass |  |

## Non-functional requirements

They are not part of the count below. "Ticked" is the state of docs/progress.md: 3 of 17.

| ID | Requirement | Ticked | Real state |
| --- | --- | --- | --- |
| NFR-01 | Map query within 1 s | No | Measured locally only (2026-12-06: 157 ms). Target server: Phase 10 |
| NFR-02 | Search within 500 ms | No | Measured locally only (2026-12-06: 36 ms). Target server: Phase 10 |
| NFR-03 | Project card within 1.5 s | No | Measured locally only (2026-12-13: 113 ms with 10 users). Target server: Phase 10 |
| NFR-04 | PDF of 10 projects within 60 s | No | Measured locally only (2026-12-15: 11.5 s at worst). Target server: Phase 10 |
| NFR-05 | 5,000 projects, 250,000 units, 100 users | No | Never measured with 100 users. Phase 10, with a new load database |
| NFR-06 | Complete Arabic and English | No | Reviewed and fixed; waits for the owner's own look at the pictures |
| NFR-07 | Supported browsers | No | Partly: Playwright's Chromium, Firefox and WebKit. No real Chrome, Edge or Safari; the streets of the map are not seen in WebKit on Windows (item 17) |
| NFR-08 | Security baseline | No | Done locally; the server's list is open (docs/security.md) |
| NFR-09 | Authorization on every request | Yes | Tested for every endpoint and role |
| NFR-10 | No secrets in the repository | Yes | gitleaks over the full history |
| NFR-11 | Personal data, logs kept 12 months | No | Removing old records is P10.2 |
| NFR-12 | Backups, a restore, error states | No | Error states pass; no backup and no restore test |
| NFR-13 | Modular monolith, tests, lint | No | Lint, typecheck and tests pass locally; CI is red (item 22) |
| NFR-14 | Keyboard, focus, contrast | Yes | axe on 65 states in each language and the keyboard walkthrough; no screen reader |
| NFR-15 | Licensed content only | No | The review before the demonstration is not done |
| NFR-16 | Docker Compose on one server | No | No server yet |
| NFR-17 | Usability | No | Visible states pass; the test with 3 participants is not done |

Must passing: 64/64
