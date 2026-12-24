# Phase 8, plan

Batch 1 covers items 0, 1, 4 and 5 of the ordered list at the top of docs/decisions.md. Approved by the
owner on 2026-12-19, with the answers below. No migration. Nothing is pushed or ticked by the batch.

## Batch 1: findings before the work

- **Item 0.** One full e2e run on the reset database (2026-12-19) left 7 published projects (6 "E2E Map …", 1
  "E2E CP Project"), 17 drafts, 12 active districts, 2 active governorates and 12 active developers.
  `map-explorer`, `content-publish` and `data-operator` have no cleanup; the other specs only unpublish. An
  active district is offered in the brokers' location filter even with no published project
  (`project-read.repository.ts`, `offeredDistrict`).
- **Item 1.** The words "never held in memory" are the test's, not the SRS's: FR-DAT-06 and NFR-08 ask for the
  size limit and the check by size. The test samples `heapUsed + arrayBuffers` without collecting garbage, so
  it probably measures buffers waiting to be collected. This is a hypothesis until step 3 proves it.
- **Item 4.** `claim` also accepts a version that is `generating`, so a second run of a stalled job can overlap
  the first; both write `catalog-pdfs/<versionId>.pdf`, and the run whose `ready()` is false removes it.
- **Item 5.** `eslint-plugin-boundaries` is already in the workspace catalog. Two edges of today's import graph
  are not what the folder READMEs expect: `api/hooks.tsx` to `components/text` and `api/lists.ts` to
  `view-models/table-model`.

## Batch 1: steps, one commit each

1. Docs: this file.
2. Item 4: a PDF name per run, and a run removes only the file it wrote. Tests: two processings of one version in
   both finishing orders (real Postgres and files), a failed run removes only its own file, the new key's
   form, and an API download of a ready version with the nested key.
3. Item 1a, measured and not committed: garbage collections logged beside the samples, the file alone five
   times and the content folder once.
4. Item 1: the test collects garbage before the baseline and before each sample, so it measures what the upload
   still holds. A mutation check (a server that keeps the chunks) must fail; not committed.
5. Item 5: the folder rule of packages/ui, with a mutation check.
6. Item 0a: the shared fixture archives its project and developer and deactivates its district; each id is
   recorded as soon as the row exists.
7. Item 0b: the same for `map-explorer`, `content-publish` and `data-operator`.
8. Item 0c: the global setup sweeps the leftovers of earlier runs, and a global teardown fails the run when
   it left something behind.
9. Docs: decisions.md, request-paths-ar.md.

Result (2026-12-19): steps 1 to 3 and 5 to 9 are done. Step 3 measured more than 16 MiB with the method of the
plan, so step 4 stopped for an owner decision, as Q6 asks (docs/decisions.md, entries of 2026-12-19).
The owner then approved the test with two collections; step 4 is done (775fa84, 2026-12-22).

## Batch 1: owner's answers

- **Q1.** An e2e project ends archived.
- **Q2.** The global setup may sweep leftovers: a standing permission for the e2e global setup only, not a
  general permission to write to the development database. Through the API, never SQL; on a local stack only;
  only projects whose name and developer name both start with "E2E ". Every id and name it changes is printed
  in the run log and listed in the batch report.
- **Q3.** Cleanup and sweep go in this order: archive the projects, archive the developer, deactivate the areas.
  The teardown also fails the run when there are more active "E2E " areas or developers than at setup.
- **Q4.** The active e2e users with the password of the repository are recorded in decisions.md only.
- **Q5.** The test gets `gc` inside its own file (`v8.setFlagsFromString`). If it is not available, the test
  fails with a clear message and never skips the measurement.
- **Q6.** The new limit is the larger of 16 MiB and four times the highest measured peak, and stays below the old
  64 MiB. A retained peak above 16 MiB in step 3 means the hypothesis is wrong: stop and report.
- **Q7.** A PDF is named `catalog-pdfs/<versionId>/<runUuid>.pdf`.
- **Q8.** The two edges of item 5 are named exceptions, with a comment in the rule and a "Known exceptions" line
  in the two READMEs.
- **Q9.** `eslint-plugin-boundaries` becomes a devDependency of packages/ui. Only that importer changes in
  pnpm-lock.yaml; `minimumReleaseAgeExclude` does not change.
- **Q10.** This file.

Confirmed before the work: no seeder or migration holds a name starting with "E2E"; the brokers' developer
filter lists developers with a published project, e2e ones too; every spec publishes under a developer of
its own.

Checks: the batch process of 2026-12-18 (docs/decisions.md), with two full e2e runs at the end and read-only
counts before and after each.

# Batch 2: P8.1 security, then P8.3 languages, accessibility and browsers

Approved by the owner on 2026-12-22, with the answers and conditions below. No migration. Nothing is pushed
or ticked by the batch. **Part A** (commits 1 to 7, P8.1) runs in one session; **Part B** (commits 8 to 14,
P8.3) in a new one.

## Batch 2: findings before the work

- **Endpoints.** 122 routes (49 GET, 73 that change state), all with `@Roles` or `@Public`; 9 are public. A route
  with neither is refused at run time, but no test names it earlier. Missing tests: 403 and 401 on the
  catalog routes, a missing CSRF token on about 69 routes, and `GET` and `DELETE` of a media file through
  another project.
- **Headers.** No CSP, frame protection or `Referrer-Policy`; `nosniff` on file downloads only; `X-Powered-By` is
  sent; JSON answers have no `Cache-Control`, except the reveal.
- **GET.** By reading, no GET changes business data: only session activity, the end of a deactivated user's
  session, the invitation rate counter in Redis and the CSRF cookie.
- **Logs.** The `Referer` header is logged as it came; nothing leaks through it today.
- **Dependencies.** 13 advisories of `pnpm audit`; `parse5` and `dompurify` run in the API, the rest are
  development tools.
- **Personal data.** A session stores the IP address and the browser's name, which no code reads.
- **Screens.** ISO dates in both languages; "Q4 2027" on Arabic screens; no page of our own for an unknown address
  or a crash; no error with Retry on the profile photo and the two logos; no axe test.
- **Terms of use and privacy policy.** Still placeholder text in both languages.

## Batch 2: steps, one commit each

Part A, security (gitleaks runs before all of it; a real secret stops the batch):

1. Docs: this section.
2. The endpoint table, generated from the registered routes into `docs/security-endpoints.md` (roles, scoping,
   rate limit, CSRF), with the role, session and CSRF tests of every route.
3. Tests: scoping of media files, no GET changes business data, no SQL or stack in an error answer.
4. API: security headers, `no-store` by default, no `X-Powered-By`, the `Referer` cleaned in the log, no IP
   address and browser name on a new session.
5. Web apps: CSP and the other headers.
6. `dompurify` 3.5.x and `parse5` 8.1.1.
7. `docs/security.md`. The gitleaks job of CI is a small commit of its own before it.

Part B, screens:

8. Dates, then the Arabic quarter.
9. Pages in both languages for an unknown address and for a crash.
10. Photo and logo errors with Retry.
11. Tests with the API blocked in Playwright.
12. axe tests, with one commit for each kind of fix.
13. Fixes from the review of every screen and of both catalog PDFs.
14. Docs: `docs/test-matrix.md`, the keyboard walkthrough, decisions.md, the UI README.

## Batch 2: owner's answers

- **Q1.** One-time permission to create, migrate, seed and drop the database `reih_scan`, with its own Redis number
  and files folder. Settings as process environment only, never in `.env`. Before every write or drop the target
  name is checked to be exactly `reih_scan`; `reih` and `reih_load` are never touched. Its login gets a random
  password that is not saved in the repository. Part B may create it again under the same rules.
- **Q2.** The gitleaks and ZAP images are pinned by version and digest.
- **Q3.** `parse5` 8.1.1 must be inside jsdom's own range; an override needs the owner first. No new
  `minimumReleaseAgeExclude` entry. The advisories of the development tools are recorded with why they are not
  reachable.
- **Q4.** Inline scripts are allowed, as an accepted risk. The rest is strict: no `unsafe-eval` in production, no
  outside script host, `object-src 'none'`, `base-uri` and `form-action` `'self'`, only the OpenFreeMap hosts the map
  needs. HSTS is for the server list only. `Permissions-Policy` denies camera, microphone and geolocation; the
  assistant phase must allow the microphone for broker-web.
- **Q5.** New sessions store no IP address and no browser name; the columns stay, empty, with no migration. The
  catalog's client name stays (FR-CAT-01). IP addresses in the API log are operational; their retention joins P10.2.
- **Q6 (Part B).** "9 تشرين الثاني 2026، 00:30" and "9 Nov 2026, 00:30" on every screen. Sorting uses the real date. A
  date is isolated in its own text direction, not in `<bdi dir="ltr">`; that rule of CLAUDE.md is updated, and
  the decision of 2026-11-08 is replaced.
- **Q7.** The endpoint table is a file of its own, linked from `docs/security.md`.
- **Q8.** gitleaks in CI: pinned, full history, values hidden. An allow-list entry names one exact finding with a
  reason, never a folder.
- **Q9 (Part B).** Firefox and WebKit for the map, the card and login, as a separate command outside `pnpm e2e`.
- **Q10.** The phone Back button, the price pills and full-size gallery images are left out, for Phase 9.
- **Q11.** The owner provides the terms of use and the privacy policy.
- **Q12.** The session is split after commit 7.

More conditions: the `no-store` default does not replace the cache headers of photos, logos and signed files; the
GET test names the columns that may change and fails on any other.

Checks of Part A: before each code commit, typecheck and lint with `--force`, Prettier and the affected tests;
after commit 5 and again after commit 6, the map, account and catalog e2e specs. The full `pnpm test` runs in CI
after the owner's push; the full local `pnpm test` and `pnpm e2e` run once, at the end of Part B.

**Correction (2026-12-24).** The run in CI did not happen: `pnpm test` stopped in CI on every push, in the PDF worker,
before the API tests ended (docs/decisions.md, 2026-12-24). The full run at the end of Part B is a local one.
