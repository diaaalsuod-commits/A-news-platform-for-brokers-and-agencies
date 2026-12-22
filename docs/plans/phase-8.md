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
