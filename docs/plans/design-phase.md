# Design phase D — apply the adopted UI before Phase 5 screens

**Status: done (2026-12-06). Next: Phase 5** (P5.1 explore backend, then P5.2 map explorer from files 05, 05-map-ar, 05b, 05c and 06b).

Inserted by the project owner on 2026-12-03, before P5.2 (broker map screens). Phase 4 finished on 2026-12-03, about two weeks ahead of plan, so the phase fits before P5 starts (planned 17 Dec).

## Order of work (owner decision, 2026-12-05)

1. **Phase D first:** apply the reference to everything already built in Phases 2–4 (account screens, agency screen, platform-admin screens, Data Operator screens). No new features.
2. **Then Phase 5, backend and frontend together:** P5.1 explore backend (map query, search suggestions, filters, NFR-01/02 on the load data) and P5.2 map explorer in broker-web, built directly from reference files 05, 05-map-ar, 05b, 05c and 06b. The project panel stays a placeholder until P6; the "In this area" list (FR-MAP-05) waits for Phase 9.
3. P6 onwards as in the build plan, each screen from its reference file.

## Reference

- `docs/design/ui-prototype-v2.pdf` — the owner's prototype (7 pages), the single visual reference.
- `docs/design/ui/` — the screen-by-screen reference built from it (open `index.html`), with `tokens.css` and `README.md` (tokens, contrast fixes, the six functional changes, the screen list with requirement IDs).

Every screen built from now on (P5 to P9) matches its file in `docs/design/ui/`. When a screen there and the SRS disagree, the SRS wins and the design file is updated.

## Steps

| Step | Content | Commits |
|---|---|---|
| D0 | Add the prototype PDF and `docs/design/ui/` to the repo; record the adoption in `docs/decisions.md` | afb5f70; capture for the review bec0e22 |
| D1 | Tokens (`README.md` values), self-hosted IBM Plex Sans + IBM Plex Sans Arabic (SIL OFL, licence file in repo), restyle of the shared components in `packages/ui`: buttons, fields, chips, badges, tabs, tables/DataTable, panels, dialogs, status lines, loading/empty/error states | D1a 01a68ca, D1b 9af0da5 |
| D2 | App shells: ops-web navy sidebar (Data Operator and Platform Admin navigation), broker-web top bar; log in, activate, reset, profile; agency screen | 53ebfb3 (dev indicator), D2a 31ae6f1, D2b 02aba74 |
| D3 | Existing ops screens restyled to match files 15–25 (developers, contacts, areas, projects, editor tabs, needs verification, agencies, staff, reference data, currencies and settings) | fixes found on the way 24c7140, 7da0080, 9b5483e; D3a 4c84b28, D3b 3ff1b11, D3c f0938c8 |
| D4 | Review: screenshots of each existing screen in English and Arabic next to its reference file; keyboard walkthrough (`apps/e2e/screens/keyboard.spec.ts`) and right-to-left check; "Not yet built" list in `docs/design/ui/README.md`; Playwright suite green | fixes 09b5f18 (keyboard), edce17a (right to left); the D4 commit (review, list, this file) |

Rules: no change to API, contracts or behaviour; Playwright and unit tests rely on labels and roles, so texts and roles stay; every pnpm/turbo command one at a time, never while a Playwright run is active; nothing ticked; Claude Code does not push.

## Then

- P5.2 map explorer → files 05, 05-map-ar, 05b, 05c, 06b.
- P6 project panel, units, reveal → files 06, 07.
- P7 catalogs and PDF → files 08–11.
- Phase 9 Should items → files 12, 13, 21, 26, 26b and the parts marked "Should".

## Open points for the owner

- Password minimum: the SRS (FR-ACC-01) says 10 characters; the prototype said 12. The reference uses 10; confirm what the code enforces.
- The reference elements left out, each with its reason and phase: `docs/design/ui/README.md`, "Not yet built".
