# REIH v1.0 progress

One box per FR and NFR in docs/srs.md (SRS v4.1, a draft that waits for the supervisor's approval). When you tick an ID, update its module counter and the total.

**Total: 67 / 104 done** (85 FR: 71 Must, 14 Should; 19 NFR)

## ACC: Accounts and access

**6 / 6 done** (6 Must, 0 Should)

- [x] FR-ACC-01 (Must) Activate account by invitation
- [x] FR-ACC-02 (Must) Log in and log out, session timeout, account lockout
- [x] FR-ACC-03 (Must) Password reset and password change
- [x] FR-ACC-04 (Must) Enforce four roles on the server
- [x] FR-ACC-05 (Must) Manage profile
- [x] FR-ACC-06 (Must) Choose language and display currency, Arabic until chosen otherwise

## AGY: Agency and team

**4 / 4 done** (4 Must, 0 Should)

- [x] FR-AGY-01 (Must) Manage agency branding
- [x] FR-AGY-02 (Must) Invite members, resend or cancel invitations
- [x] FR-AGY-03 (Must) See members and pending invitations
- [x] FR-AGY-04 (Must) Change member role, deactivate or reactivate member

## MAP: Map

**4 / 6 done** (4 Must, 2 Should)

- [x] FR-MAP-01 (Must) Interactive map of Syria, opening on Damascus, with zoom and pan
- [x] FR-MAP-02 (Must) Project markers, distinct marker for upcoming projects
- [x] FR-MAP-03 (Must) Marker clusters with counts
- [x] FR-MAP-04 (Must) Load only visible projects that match the filters
- [ ] FR-MAP-05 (Should) Results list beside the map
- [ ] FR-MAP-06 (Should) Keep map state in the page address

## FLT: Search and filters

**8 / 9 done** (8 Must, 1 Should)

- [x] FR-FLT-01 (Must) Search names with suggestions
- [x] FR-FLT-02 (Must) Location filter
- [x] FR-FLT-03 (Must) Developer filter
- [x] FR-FLT-04 (Must) Price filter
- [x] FR-FLT-05 (Must) Handover filter
- [x] FR-FLT-06 (Must) Stage filter
- [x] FR-FLT-07 (Must) Unit filters: property type, layout, size
- [ ] FR-FLT-08 (Should) More filters: ownership, furnishing, levels, price per area, down payment
- [x] FR-FLT-09 (Must) Active filter counts, remove one or clear all

## PRJ: Project card

**9 / 9 done** (9 Must, 0 Should)

- [x] FR-PRJ-01 (Must) Project card: gallery, header, description, close
- [x] FR-PRJ-02 (Must) Information tab
- [x] FR-PRJ-03 (Must) Last verification and "Stale data" badge
- [x] FR-PRJ-04 (Must) Amenities tab
- [x] FR-PRJ-05 (Must) Payment Plans tab
- [x] FR-PRJ-06 (Must) Documents & Videos tab
- [x] FR-PRJ-07 (Must) Seller tab with numbers hidden
- [x] FR-PRJ-08 (Must) "Add to catalog" and "Full units list" actions
- [x] FR-PRJ-09 (Must) Expected launch date and "Preliminary" label

## UNT: Units

**4 / 5 done** (4 Must, 1 Should)

- [x] FR-UNT-01 (Must) Units tab grouped by layout
- [x] FR-UNT-02 (Must) Unit card
- [x] FR-UNT-03 (Must) Full units list: sort, filter, floor order
- [x] FR-UNT-04 (Must) Unit card actions: "Add to catalog" and "Contact"
- [ ] FR-UNT-05 (Should) Unit price history

## CNT: Sales contacts

**2 / 3 done** (2 Must, 1 Should)

- [x] FR-CNT-01 (Must) Reveal sales contact, with logging
- [ ] FR-CNT-02 (Should) Daily reveal limit
- [x] FR-CNT-03 (Must) Call, open WhatsApp or copy after a reveal

## CAT: Catalogs and presentation

**7 / 9 done** (7 Must, 2 Should)

- [x] FR-CAT-01 (Must) Create catalog, add projects and units
- [x] FR-CAT-02 (Must) Edit catalog items: remove, reorder, payment plan, notes
- [x] FR-CAT-03 (Must) Catalog settings
- [x] FR-CAT-04 (Must) Generate branded A4 PDF
- [x] FR-CAT-05 (Must) Background generation with status and retry
- [x] FR-CAT-06 (Must) Frozen catalog versions
- [x] FR-CAT-07 (Must) Catalog library
- [ ] FR-CAT-08 (Should) Presentation mode
- [ ] FR-CAT-09 (Should) Catalog color themes

## FAV: Favorites

**0 / 1 done** (0 Must, 1 Should)

- [ ] FR-FAV-01 (Should) Favorites: projects, units, developers

## LOC: Localization

**4 / 4 done** (4 Must, 0 Should)

- [x] FR-LOC-01 (Must) Prices in SYP, converted display beside SYP
- [x] FR-LOC-02 (Must) Areas and price per area in m² only
- [x] FR-LOC-03 (Must) Arabic and English names, with fallback
- [x] FR-LOC-04 (Must) Syria as the only market, every area keeps its country

## DAT: Content management

**10 / 12 done** (10 Must, 2 Should)

- [x] FR-DAT-01 (Must) Manage developers
- [x] FR-DAT-02 (Must) Manage sales contacts
- [x] FR-DAT-03 (Must) Manage governorates and districts
- [x] FR-DAT-04 (Must) Create and edit projects
- [x] FR-DAT-05 (Must) Publish only complete projects
- [x] FR-DAT-06 (Must) Upload media and documents with source and license note
- [x] FR-DAT-07 (Must) Manage payment plans
- [x] FR-DAT-08 (Must) Manage units
- [x] FR-DAT-09 (Must) Permanent unit price and status history
- [x] FR-DAT-10 (Must) Verify project, "Needs verification" list
- [ ] FR-DAT-11 (Should) Upload district boundary as GeoJSON
- [ ] FR-DAT-12 (Should) Import units from CSV or XLSX

## ADM: Platform administration

**6 / 10 done** (6 Must, 4 Should)

- [x] FR-ADM-01 (Must) Manage agencies, first Agency Admin invitation
- [x] FR-ADM-02 (Must) Suspend or reactivate agency
- [x] FR-ADM-03 (Must) Manage staff accounts and invitations
- [x] FR-ADM-04 (Must) Manage reference data
- [x] FR-ADM-05 (Must) Display currencies and dated exchange rates
- [x] FR-ADM-06 (Must) Settings: stale threshold, invitation validity, reveal limit
- [ ] FR-ADM-07 (Should) Review reveal log
- [ ] FR-ADM-08 (Should) Audit log of administrative actions
- [ ] FR-ADM-09 (Should) Member limit per agency
- [ ] FR-ADM-10 (Should) Operations Dashboard overview

## AIA: AI assistant

**0 / 7 done** (7 Must, 0 Should)

- [ ] FR-AIA-01 (Must) Ask in Arabic or English for units, answered from REIH data
- [ ] FR-AIA-02 (Must) Refine the previous search in the same conversation
- [ ] FR-AIA-03 (Must) Alternatives by fixed rules when nothing matches
- [ ] FR-AIA-04 (Must) Questions about a named project
- [ ] FR-AIA-05 (Must) No contact numbers, fixed reply out of scope, ask which one is meant
- [ ] FR-AIA-06 (Must) Speak a question and hear a short summary
- [ ] FR-AIA-07 (Must) Limits per user, clear message when the service is unavailable

## NFR: Non-functional requirements

**3 / 19 done**

- [ ] NFR-01 (Performance) Map query within 1 s at the 95th percentile
- [ ] NFR-02 (Performance) Search suggestions within 500 ms at the 95th percentile
- [ ] NFR-03 (Performance) Project card within 1.5 s at the 95th percentile
- [ ] NFR-04 (Performance) PDF catalog of up to 10 projects within 60 s
- [ ] NFR-05 (Capacity) 5,000 projects, 250,000 units, 100 concurrent users
- [ ] NFR-06 (Localization) Complete Arabic and English, local formats, Syria time
- [ ] NFR-07 (Compatibility) Supported browsers, desktop and tablet, phones for map and card
- [ ] NFR-08 (Security) Security baseline: HTTPS, Argon2id, CSRF, rate limits, upload checks
- [x] NFR-09 (Security) Server-side authorization and data scoping on every request
- [x] NFR-10 (Configuration) No secrets in the repository, .env.example lists names only
- [ ] NFR-11 (Privacy) Limited personal data, logs kept 12 months
- [ ] NFR-12 (Reliability) Daily backups kept 7 days, restore test, error states with retry
- [ ] NFR-13 (Maintainability) Modular monolith, versioned migrations, automated tests, linting
- [x] NFR-14 (Accessibility) Keyboard use, visible focus, WCAG 2.1 AA contrast
- [ ] NFR-15 (Content licensing) Only licensed or self-produced data and media
- [ ] NFR-16 (Deployment) Docker Compose on one Linux server behind HTTPS
- [ ] NFR-17 (Usability) Visible states, first-time broker done within 10 minutes
- [ ] NFR-18 (Privacy) Only the masked question and filters by name leave the server; no conversation text stored or logged
- [ ] NFR-19 (Quality) 60 questions: 90% right intent, 85% exactly the right filters

## Notes

- Phase 5: check the 30 demo projects on the map; move any that fall in the sea.
