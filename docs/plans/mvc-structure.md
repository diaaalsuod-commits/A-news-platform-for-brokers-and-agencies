# MVC folders inside each module

Approved by the project owner on 2026-12-14 with the recommended answers to all eight questions, and
one change for part B: the folder for shared screen parts is `screens/common/`, not `screens/shared/`,
so it is not confused with `apps/api/src/shared`.

Branch: `mvc-structure`, created from `phase-6`. Behaviour does not change. Nothing is ticked in
docs/progress.md, and the owner pushes.

## Rules

- `git mv` keeps the history. Inside a file only import paths change, except the four comments of
  answer 6. Tests move with their files.
- Every module boundary and table-ownership rule stays (NFR-13): only index.ts across modules;
  shared/ imports no module; models/rules/ imports no Nest and no Drizzle.
- `pnpm db:generate` must produce no new migration.
- `docker ps` before every test run: the owner's gitlab container must be stopped. One pnpm or turbo
  command at a time.
- Ask before any history rewrite.

## Findings

- The code already respects the layers: no controller imports a repository, no service imports a
  controller, and Drizzle is imported only in infrastructure/.
- Nothing outside a module reaches inside it: src/*.ts, src/cli and the tests import only index.ts.
- Two configs fail silently when a folder is missed. drizzle.config.ts would no longer see a moved
  table, and db:generate would write a migration that drops it. The ESLint rule knows only domain/, so
  a Nest import in models/rules/ passes. Both therefore accept the old and the new folders from the
  pilot on, and the last code commit of part A removes the old ones.

## Part A: where everything goes

| Old | New |
|---|---|
| `api/*` | `controllers/` |
| `application/*` | `services/` |
| `application/*.listener.ts` | `services/listeners/` |
| `domain/*` | `models/rules/` |
| `infrastructure/*.schema.ts` | `models/schema/` |
| `infrastructure/*.repository.ts` | `models/repositories/` |
| `infrastructure/*.seed.ts` | `models/seeds/` |
| `infrastructure/password-hasher.ts` (identity) | `models/security/` |

index.ts and `<module>.module.ts` stay at the module root. index.ts stays the only public API. Every
module gets a README.md: purpose, tables it owns, endpoints, the services it calls in other modules
through their index.ts, and one request traced through its files.

"→ rules" means renamed to `*.rules.ts`, "→ service" renamed to `*.service.ts`. Files not named here
keep their names.

| Module | controllers/ | services/ | models/ |
|---|---|---|---|
| contact (pilot) | contact.controller | reveal-contact.service | rules: reveal-policy → reveal.policy, rate-limits → rules; schema 1; repositories 1 |
| explore | 1 controller | explore.service | rules: criteria → rules |
| project-query | 1 controller | project-query.service | rules: display, order → rules |
| agency | 3 controllers, own-agency.ts | 2 services | rules: agency-status, branding → rules; schema 1; repositories 2; seeds 1 |
| admin | 7 controllers | 4 services; rates-reader, reference-data-reader, settings-reader → service | rules: rates, reference-kinds → rules; schema 1; repositories 4; seeds 1 |
| identity | 2 controllers, guards.ts, auth-cookies.ts, rate-limit-keys.ts, rate-limits.test.ts | 7 services; account-links, user-directory → service; ports.ts, tokens.ts; listeners/session-termination.listener.ts | rules: account-, link-, login-, session-policy → *.policy.ts, roles, rate-limits → rules; schema 1; repositories 5; seeds 1; security/password-hasher.ts |
| content | 8 controllers | 9 services; project-read-model, sales-contact-reader, publish-gate → service; errors.ts, ports.ts | rules: area, developer, floor, media, payment-plan, project, sales-contact, uae-bounds, unit → rules, issues.ts as it is; schema 1; repositories 8; seeds 1 |
| catalog, favorites | empty | empty | schema 1 each |

## Configs

| File | Change |
|---|---|
| apps/api/drizzle.config.ts | add `./src/modules/*/models/schema/*.schema.ts`; remove the old glob at the end |
| apps/api/eslint.config.mjs | rule 3 covers `models/rules/**` and forbids @nestjs/*, drizzle-orm and the other models/ folders |

No change is needed in vitest.config.ts, the tsconfigs, nest-cli.json, the package.json scripts,
turbo.json, CI or test/module-graph.test.ts: their globs are recursive or do not name the layers.

## Steps

1. Baseline `pnpm test`, to compare the counts with.
2. Pilot: contact, with both configs, its README and this file. Then stop and report.
3. One commit each: explore, project-query, agency, admin, identity, content, catalog, favorites.
4. Cleanup commit: remove the old paths from both configs and prove the lint rules again.
5. Its own commit: ESLint also enforces controllers → services → models (answer 7).
6. Docs commit: CLAUDE.md (repository layout, layer rules), docs/decisions.md, and
   docs/code-structure-ar.md with five request traces: log in; map with a filter; open a project card;
   reveal a contact; a Data Operator publishes a project. Older entries of docs/decisions.md keep
   their old paths, because they are history.
7. At the end, one at a time: docker ps, `pnpm lint`, `pnpm typecheck`, `pnpm test`, the full e2e
   suite, and the API started once with a call to /api/v1/health.

Every module commit: lint and typecheck; the module's unit and API tests and module-graph.test.ts; the
schema or seed integration tests when those files move; `pnpm db:generate` adds nothing; and a script
compares each moved file with its old version, where only import paths may differ.

Lint proof, in the pilot and in the cleanup: a temporary file for each violation, then deleted.
Another module's internal file; shared/ importing a module; models/rules/ importing Nest, Drizzle, a
repository or a schema.

Known issues: the 200 MB video test of content-media.e2e.test.ts often fails when it runs with only a
few other files (docs/decisions.md, 2026-12-03, for P8). The e2e suite adds more "E2E …" data to the
development database. Keep the output of `pnpm dev` during the full e2e run (watch item of
2026-12-05).

## Answers

1. Files in models/rules/ without a suffix are renamed to *.rules.ts or *.policy.ts. issues.ts is the
   exception: it holds only a type.
2. Readers and other injectable classes in services/ become *.service.ts. Class names do not change.
3. Seeds go to models/seeds/, because they write the module's own tables. The password hasher goes to
   models/security/: the identity seed uses it, and in services/ a model would import a service.
4. Guards, cookies, rate-limit keys and own-agency.ts go to controllers/ with their names, because
   they only handle HTTP.
5. No controllers/dto/: there are no DTO files, the shapes are zod schemas in packages/contracts.
6. Four comments that name old paths are corrected: project.repository.ts, identity.module.ts,
   packages/contracts/src/content.ts and packages/ui/src/map/map-model.ts.
7. ESLint also enforces the direction controllers → services → models, in its own commit.
8. .gitkeep files stay only in catalog and favorites, in their new empty folders; the other five go.

## Part B: packages/ui/src/screens (only after part A is done and approved)

Cancelled by the project owner on 2026-12-15: replaced by docs/plans/laravel-mvc.md.

screens/index.ts stays where it is, so neither web app changes. One commit per feature.

| Feature | views/ | hooks/ | models/ |
|---|---|---|---|
| admin | 4 | – | – |
| content | 12 | project-cache.ts → use-project-updated.ts | media-model; plan-editor, project-form, project-tabs, publish-blockers, unit-form, unit-history, verify-form → *-model.ts |
| explore | 5 | – | explore-model, marker-model |
| project | 15 | 4 use-* files | project-model |
| account (new) | activate, home, login, no-access, password-reset, profile | – | – |
| agency (new) | agency-settings | – | – |
| common (new) | parts, logo-upload, milestone-timing | – | – |

Hooks written inside a .tsx file, such as useCurrencyLabel in filter-bar.tsx, stay there: taking them
out would change code, not only move it.
