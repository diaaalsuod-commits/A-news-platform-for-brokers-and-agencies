# Classic MVC layout, Laravel style (replaces part B of mvc-structure.md)

Status: approved by the project owner on 2026-12-15 with the recommended answers, except Q1 and
Q3 (below). Branch `mvc-structure`, starting from part A
(HEAD 1737a2b). Part B of docs/plans/mvc-structure.md is cancelled. Nothing is ticked in
docs/progress.md, nothing is pushed.
Carried out on 2026-12-15 in commits 2 to 21 on `mvc-structure`; the decisions are in docs/decisions.md
(2026-12-15). The later step (files over 8 KB) is still open.

## Rules

- Behaviour does not change. `git mv` only. Inside a moved file only import specifiers change, plus
  NestJS wiring where a module file moves, plus the exceptions listed under "Exceptions" (each named
  by file and line).
- Proof for every commit: a comparison script reads the move table (`docs/plans/laravel-mvc-moves.tsv`,
  old path → new path) and, for each pair, compares the old blob with the new file after removing
  every import/export specifier string; any other difference fails, unless it is a listed exception.
  It also fails on a file added or deleted that the table does not name.
- `pnpm db:generate` adds no migration after every commit that moves a model or the migrations.
- Table ownership: only `repositories/<area>/` and `database/seeders/<area>.seeder.ts` import
  `models/<area>/`. Enforced by ESLint and proven on a deliberate violation.
- `docker ps` before every test run (gitlab must be stopped); one pnpm or turbo command at a time;
  `pnpm dev` stopped while files move, and `dist/` checked for stale or empty .js afterwards.

## Areas

| Old module or shared folder | Area folder name |
|---|---|
| identity | `auth` |
| admin, agency, content, explore, catalog, favorites | same name |
| project-query | `projects` |
| contact | `contacts` |
| shared/files (controller) | `files` |
| shared/http (health) | `health` |
| shared/audit | `audit` (models and seeder only) |

File names and class names stay: `providers/identity.module.ts` still exports `IdentityModule`,
`services/projects/project-query.service.ts` still exports `ProjectQueryService`.

## Backend: every current folder and its new place (apps/api)

| Current | New |
|---|---|
| `src/main.ts`, `src/app.setup.ts` | stay at `src/` |
| `src/app.module.ts` | `src/providers/app.module.ts` |
| `src/identity-ports.module.ts`, `src/content-ports.module.ts` | `src/providers/` |
| `src/modules/<m>/<m>.module.ts` | `src/providers/<m>.module.ts` |
| `src/modules/<m>/controllers/*.controller.ts` | `src/controllers/<area>/` |
| `src/modules/identity/controllers/{guards,auth-cookies,rate-limit-keys}.ts` | `src/middleware/` |
| `src/modules/agency/controllers/own-agency.ts` | `src/middleware/` |
| `src/modules/<m>/services/*` (services, readers, ports.ts, errors.ts, tokens.ts) | `src/services/<area>/` |
| `src/modules/identity/services/listeners/session-termination.listener.ts` | `src/listeners/` |
| `src/modules/<m>/models/repositories/*` | `src/repositories/<area>/` |
| `src/modules/<m>/models/schema/<m>.schema.ts` | `src/models/<area>/<name>.model.ts` (see Q3) |
| `src/modules/<m>/models/rules/*.rules.ts`, `*.policy.ts`, `issues.ts` | `src/policies/<area>/*.policy.ts` (`issues.ts` keeps its name) |
| `src/modules/<m>/models/seeds/<m>.seed.ts` | `src/database/seeders/<area>.seeder.ts` (see Q1) |
| `src/modules/identity/models/security/password-hasher.ts` | `src/support/security/password-hasher.ts` |
| `src/modules/<m>/index.ts` | `src/services/<area>/index.ts`, the area's public API (see Q5) |
| `src/modules/<m>/README.md` | `docs/areas/<area>.md` (see Q7) |
| `src/modules/{catalog,favorites}/**/.gitkeep` | deleted; these areas have only models and a provider |
| `src/shared/config/{env.schema,env.token,index}.ts` | `src/config/`; `config.module.ts` → `src/providers/` |
| `src/shared/events/{domain-events,event-bus,index}.ts` | `src/events/`; `events.module.ts` → `src/providers/` |
| `src/shared/mail/{mail.service,templates,mail-delivery-error,index}.ts` | `src/mail/`; `mail.module.ts` → `src/providers/` |
| `src/shared/database/*` | `src/support/database/`; `database.module.ts` → `src/providers/`; `seed-helpers.ts` → `src/database/seeders/` |
| `src/shared/files/{file-storage,file-types,signed-urls,svg,byte-range,index}.ts` | `src/support/files/`; `files.controller.ts` → `src/controllers/files/`; `files.module.ts` → `src/providers/` |
| `src/shared/localization/*` | `src/support/localization/` |
| `src/shared/queue/*` | `src/support/queue/`; `queue.module.ts`, `redis.module.ts` → `src/providers/` |
| `src/shared/http/{app-error,cookies,log-destination,logger.options,log-safety,multipart,request-user,zod-validation.pipe,index}.ts` | `src/support/http/` |
| `src/shared/http/{http-exception.filter,public.decorator,roles.decorator,rate-limit}.ts` | `src/middleware/` |
| `src/shared/http/health.controller.ts` / `health.service.ts` | `src/controllers/health/` / `src/services/health/` |
| `src/shared/http/http.module.ts` | `src/providers/` |
| `src/shared/audit/audit.schema.ts` / `audit.seed.ts` / `audit.module.ts` | `src/models/audit/audit.model.ts` / `src/database/seeders/audit.seeder.ts` / `src/providers/`; `index.ts` deleted |
| `src/cli/*.ts` | `src/console/` |
| `drizzle/` (4 .sql, `meta/` with 4 snapshots and `_journal.json`) | `src/database/migrations/`, same files, same journal |
| `test/*.e2e.test.ts` | `tests/feature/<area>/` (table below) |
| `test/{migrations,schema.integration,seeds.integration}.test.ts` | `tests/feature/database/` |
| `test/{shared-services.integration,log-safety.e2e,log-free-text.e2e}.test.ts` | `tests/feature/support/` |
| `test/e2e-read-project.cli.test.ts` | `tests/feature/console/` |
| `test/module-graph.test.ts` | `tests/unit/architecture/area-graph.test.ts` (rewritten, see Exceptions) |
| `test/contracts-dist.test.ts` | `tests/unit/architecture/` |
| `test/support/*` (postgres, identity-app, content-fixtures, run-ts.mjs, postgres.test) | `tests/support/` |
| `src/**/*.test.ts` (46 files) | `tests/unit/<area>/` next to the layer name, e.g. `tests/unit/contacts/reveal.policy.test.ts`, `tests/unit/support/files/svg.test.ts`, `tests/unit/middleware/http-exception.filter.test.ts`, `tests/unit/console/seed-guards.test.ts` |

Rules renamed `*.rules.ts` → `*.policy.ts` (Q6): 21 files. Example: `rate-limits.rules.ts` →
`policies/contacts/rate-limits.policy.ts`.

Feature tests by area:

| Area | test files |
|---|---|
| auth | account, auth |
| admin | admin-access, admin-agencies, admin-currencies-settings, admin-reference, admin-staff |
| agency | agency-access, agency-branding, agency-members |
| contacts | contact-reveal, contact-numbers-guard |
| content | content-* (14), project-read-model, project-read-model-card, project-read-model-explore |
| explore / projects | explore / project-query |
| files / health | files-download / health |

## Frontend: packages/ui/src

| Current | New |
|---|---|
| `screens/index.ts` | `views/index.ts`; package export `./screens` points there, so `@reih/ui/screens` is unchanged |
| `screens/{activate,home,login,no-access,password-reset,profile}.tsx` | `views/account/` |
| `screens/agency-settings.tsx` | `views/agency/` |
| `screens/admin/*.tsx` | `views/admin/` |
| `screens/content/*.tsx` (12, incl. location-fields, parts, verify-dialog) | `views/content/` |
| `screens/explore/*.tsx` (5) | `views/explore/` |
| `screens/project/*.tsx` (15) | `views/project/` |
| `screens/project/use-*.ts` (4), `screens/content/project-cache.ts` → `use-project-updated.ts` | `hooks/` |
| `screens/{parts,logo-upload,milestone-timing}.tsx` | `components/` |
| `data-table, dialog, forms, popover, tabs, text, shell, health-panel` (.tsx) | `components/` |
| `screens/content/{media-model,plan-editor,project-form,project-tabs,publish-blockers,unit-form,unit-history,verify-form}.ts`, `screens/explore/{explore-model,marker-model}.ts`, `screens/project/project-model.ts`, `popover-model.ts`, `table-model.ts` | `view-models/*-model.ts` (flat; the ones without `-model` get it), tests beside them |
| `api/*` | stays |
| `map/*` (map-model stays here) | stays |
| `decimal, digits, format, form-issues, language-list, link-token, names, tab-storage, app-config` (.ts) | `utils/`, tests beside them |
| `styles.css`, `tokens.test.ts` | `styles/` |
| `font.ts, i18n-request.ts, navigation.ts, routing.ts` | stay at `src/` (Next.js entry points, Q10) |
| `digits.test.ts` scan part, `rich-messages.test.ts`, `app-urls.test.ts`, `content-helpers.test.ts` | stay at `src/` (Q11) |

The web apps change nothing: they import only `@reih/ui/{screens,font,i18n-request,providers,routing,styles.css}`.

## Configs to change

| File | Change |
|---|---|
| `apps/api/drizzle.config.ts` | schema: `./src/support/database/enums.ts`, `./src/models/**/*.model.ts`; out: `./src/database/migrations`. During the move both old and new globs (out moves in its own commit) |
| `apps/api/eslint.config.mjs` | new elements and policies (below); old `module`/`shared` elements stay until cleanup |
| `apps/api/vitest.config.ts` | include `tests/**/*.test.ts`; `src/**` and `test/**` kept until cleanup |
| `apps/api/tsconfig.json` | include `src`, `tests` (and `test` until cleanup) |
| `apps/api/tsconfig.build.json` | no change: rootDir stays `src`; tsc compiles no .sql and imports no meta/*.json, so dist gets neither, and nothing reads them from dist |
| `apps/api/nest-cli.json` | no change (sourceRoot `src`, entry `main`) |
| `apps/api/package.json` | `dist/cli/` → `dist/console/` in 8 scripts; script names unchanged, so apps/e2e is unaffected |
| `.prettierignore` | `apps/api/drizzle/meta/` → `apps/api/src/database/migrations/meta/` (else `pnpm lint` fails on the snapshots) |
| `packages/ui/package.json` | exports: `./screens` → `src/views/index.ts`, `./styles.css` → `src/styles/styles.css`, `./health-panel` → `src/components/health-panel.tsx`, `./app-config` → `src/utils/app-config.ts`; export names unchanged |
| `turbo.json` | no change |
| `.github/workflows/ci.yml` | no change (same commands) |
| `apps/e2e/local-stack.ts`, `apps/e2e/tests/support.ts` | comments only (`src/cli` → `src/console`) |

## ESLint (apps/api): elements and rules

Elements: `controller` `src/controllers/*`, `service` `src/services/*`, `repository`
`src/repositories/*`, `model` `src/models/*`, `policy` `src/policies/*`, `seeder`
`src/database/seeders/*.seeder.ts` (all capture `area`); `middleware`, `providers`, `support/*`,
`config`, `events`, `listeners`, `mail`, `console`, app files `src/*.ts`; `tests`.

1. Direction: controller → service, policy, middleware, support. service → repository, policy,
   events, mail, config, support. repository → model, policy, support. model → `support/database`
   only. Nothing imports a layer above it.
2. Ownership: repository and seeder of area A → model of area A only. No service, controller,
   middleware or console file imports a model.
3. Cross-area: a file of area A reaches area B only through `services/B/index.ts`.
4. Policies are pure: no `@nestjs/*`, no `drizzle-orm`, no area folder except own-area policies; pure
   support (localization, file-types) allowed.
5. Middleware imports `services/<area>/index.ts` only, never a service file.
6. Support imports no area, no middleware, no providers (config allowed, as today).
7. Providers may import anything (wiring only); listeners → `services/*/index.ts`, events.
8. The one-way graph stays (P3.1, P4.1): auth imports no other area; agency not admin; content only
   admin; admin and agency not content.

Proof: one temporary file per rule (11 violations), lint shows each message, files deleted.
`tests/unit/architecture/area-graph.test.ts` checks the same graph and has its own cycle test.

## Exceptions (non-import changes, each listed in the move table)

1. Barrels: module and shared `index.ts` lose the lines that export a Nest module class or a seed;
   `services/auth/index.ts` gains `SessionService`, `isWellFormedToken`, `tokensMatch` for middleware.
   Importers of those then import from `providers/` or `database/seeders/`.
2. Path strings by `import.meta.dirname`: migrations.test, schema.integration, seeds.integration,
   tests/support/identity-app (`'../drizzle'` → new depth and `src/database/migrations`), contracts-dist
   (depth), e2e-read-project.cli.test (`test/support/run-ts.mjs`, `src/cli/…`), run-ts.mjs comment.
3. module-graph.test.ts is rewritten as area-graph.test.ts (new logic, reviewed separately).
4. eslint.config.mjs, drizzle.config.ts and the configs above.
5. Comments that name an old path, corrected in the same commit (listed by line in the report).

## Order of commits

0. Baseline, no commit: `docker ps`; `pnpm test` (1,751); `pnpm db:generate` (nothing); vitest file
   list saved for comparison.
1. Docs: this plan, the move table, and one line in mvc-structure.md that part B is cancelled.
2. **Pilot, contacts**: controller, service, repository, model, two policies, provider, unit and
   feature tests, docs/areas/contacts.md; configs accept old and new; area-graph test reads both
   layouts; lint proofs for the rules contacts can show. **Stop**: tree, diff stat, comparison,
   test counts.
3. Migrations: `drizzle/` → `src/database/migrations/`, drizzle `out`, .prettierignore, path strings.
   Checked first (Q1): drizzle-kit `out`, the test path strings, Dockerfiles (none in the repo),
   scripts/deploy.sh (none), CI (pnpm commands only), and no .sql needed in dist.
4. config, events, mail.
5. support: database, files, localization, queue, http utilities, security (password hasher).
6. middleware, health, files controller, audit, app.module and the ports modules → providers.
7–12. One commit per area: explore, projects, agency, admin, auth (+ listener), content.
13. catalog and favorites.
14. console: `src/cli` → `src/console`, package.json scripts, e2e comments.
15. Remaining tests: `test/` → `tests/feature/`, `tests/support/`.
16. Cleanup: old paths out of every config, empty folders gone, area-graph on one layout, all lint
    proofs again.
17–20. Frontend: components + utils + styles (+ package.json exports); view-models; hooks; views
    (one commit per area folder is possible if you prefer).
21. Docs: CLAUDE.md, docs/decisions.md, docs/code-structure-ar.md, docs/areas/*.md.
22. Final, one at a time: `docker ps`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (1,751), full e2e,
    API started once with `/api/v1/health`.

Every code commit: lint, typecheck, the moved tests plus area-graph, `pnpm db:generate`, the
comparison, and the vitest file count unchanged.

## Risks

1. drizzle-kit drops a table it cannot find: both globs until cleanup, db:generate after each move.
2. `dist/cli` → `dist/console`: scripts change in the same commit; stale `dist/` removed.
3. Tests that scan folders shrink silently when moved (digits, rich-messages, module-graph): they stay
   at the root or are rewritten and proven against a violation.
4. Path strings are not imports, so typecheck does not catch them: listed, and their tests run.
5. Nest DI: module files move whole; APP_GUARD order (session, CSRF, role) and providers unchanged.
6. Barrel edits can create ESM import cycles: every API feature test boots the app.
7. Vitest include change can drop tests: file count compared, not only the total.
8. Weaker encapsulation: one feature now spans six folders and `services/<area>/index.ts` replaces the
   Nest module boundary as public API; lint and area-graph carry NFR-13.
9. Git rename detection on small, edited files (barrels): the move table, not git, is the reference;
   `git log --follow` checked on samples.
10. Known flakes: the 200 MB video test of content-media; e2e adds "E2E …" data to the dev database.

## Later step: files over 8 KB (no split now)

First, owner's order: content.model.ts and admin.model.ts, one file per table. Done on 2026-12-15
(00b7b94 and 8f57abf); the other files below are still open.

API source: content.seed 30 KB (by kind: areas, demo, load), project-read.repository 29 KB (markers,
card, units, filters), project.repository 16 KB (write vs. list), project-query.service 15 KB (card
vs. units), content.model 14 KB (see first item: developer, sales-contact, area, project,
project-verification, payment-plan, unit, media-file, unit-history, link tables), unit.service 12 KB,
sales-contact.repository 11 KB, unit.repository 10 KB, admin.seeder 10 KB, agency.service 10 KB,
reference-data.repository 9 KB, user-directory.service 9 KB, directory.repository 8 KB,
project.service 8 KB. Each split along its existing sections, one commit per file, proven by a script
that the new files' bodies concatenate to the old one.

UI: styles.css 56 KB (tokens, layout, per view), filter-bar 28 KB, projects 28 KB, project-units
23 KB, explore-model 18 KB, project-media 18 KB, sales-contacts 16 KB, profile 16 KB, project-panel
15 KB, project-plans 15 KB, agencies 14 KB, shell 14 KB, developers 13 KB, reference-data 13 KB,
agency-settings 13 KB, areas 13 KB, forms 12 KB, parts 12 KB, map-explorer 12 KB, explore-map
12 KB, units-screen 11 KB, currencies-settings 11 KB, client 9 KB, search-box 9 KB. Typical split:
sub-components and hooks written inside a view into their own files.

Tests over 8 KB (25 files, largest account.e2e 39 KB, content-units 37 KB): split by describe block.

## Open questions and recommended answers

1. Answered by the owner: one database folder, `src/database/`, with `migrations/` (the same .sql
   files, meta/ and _journal.json) and `seeders/`. rootDir stays `src`; the build is unchanged and
   the seed command is `dist/console/seed.js`. If any check before the migrations commit blocks
   this, stop, tell the owner, and use `apps/api/database/migrations/` instead.
2. Models: `src/models/<area>/` (recommended; lint reads the owner from the folder) or flat
   `src/models/` with an owner map in eslint.config.mjs.
3. One file per table: not now, because a split changes file contents. Each schema file moves whole:
   single tables `contacts/contact-reveal.model.ts`, `favorites/favorite.model.ts`,
   `audit/audit-log.model.ts`; close groups `auth/user.model.ts` (users, sessions, invitations,
   reset tokens), `agency/agency.model.ts`, `catalog/catalog.model.ts`, `admin/admin.model.ts`,
   `content/content.model.ts`. Agreed by the owner for now; splitting admin and content per table is the first item of the
   later step.
4. Area names `auth`, `projects`, `contacts`, file and class names unchanged (recommended).
5. Cross-area public API: `services/<area>/index.ts` (recommended), not one index per layer.
6. Rename all `*.rules.ts` to `*.policy.ts`: yes (recommended).
7. Module READMEs → `docs/areas/<area>.md`, rewritten in the docs commit (recommended).
8. guards, auth cookies, rate-limit keys, own-agency.ts → `middleware/` (recommended).
9. Password hasher → `support/security/` (recommended): seeders and services both use it.
10. ui Next.js entry files (font, i18n-request, navigation, routing) stay at `src/` (recommended);
    moving font.ts would change its four `../fonts/…` paths.
11. ui tests that scan the tree stay at `src/` (recommended).
12. Nest modules defined inside another file (RateLimitModule in rate-limit.ts, LogDestinationModule in
    log-destination.ts) stay there; no split (recommended).
13. Move table committed with the plan; comparison script kept outside the repo and shown in each
    report (recommended), or committed under `apps/api/scripts/`.
