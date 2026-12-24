# REIH v1.0 — rules for AI coding assistants

## What this is
REIH (Real Estate Intelligence Hub) is a B2B web platform for real-estate brokers in Syria (Damascus first; SRS v4.1, D-04, D-05):
a map of developers' off-plan projects, filters, project and unit details, sales-contact reveal,
branded PDF catalogs, and a chat assistant that turns a question into filters. Graduation project, one developer, deadline 31 January 2027.
Source of truth: docs/srs.md (SRS v4.1, a draft that waits for the supervisor's approval; v4.0 plus module AIA). Every feature traces to an ID: FR-XXX-nn, NFR-nn, BR-nn, UC-nn.n, D-nn.
Never invent requirements. If the SRS is silent or ambiguous, stop and ask me.

## Stack (decided in SRS 2.5 — do not change)
- pnpm workspaces + Turborepo, TypeScript strict, Node 24 LTS
- apps/api: NestJS modular monolith, REST + JSON under /api/v1
- apps/pdf-worker: NestJS standalone app, BullMQ consumer, Playwright (headless Chromium)
- apps/broker-web (Broker, Agency Admin) and apps/ops-web (Data Operator, Platform Admin):
  Next.js App Router, TanStack Query, next-intl (ar = rtl, en = ltr)
- PostgreSQL 16 + PostGIS 3.4 + pg_trgm + citext; Drizzle ORM + drizzle-kit migrations
- Redis 7 + BullMQ; MapLibre GL JS + OpenFreeMap tiles; Caddy (HTTPS); Docker Compose; Mailpit in dev
- zod schemas in packages/contracts, shared by API and web; Argon2id for passwords
- Tests: Vitest (unit), Supertest + Testcontainers postgis/postgis:16-3.4 (API), Playwright (e2e)
Ask me before adding any other runtime dependency.

## Repository layout
apps/api/src/                    layers, Laravel style, one folder per area inside a layer (docs/plans/laravel-mvc.md)
  controllers/<area>/            *.controller.ts, HTTP only (no dto/: shapes are zod in packages/contracts)
  middleware/                    guards, auth cookies, rate limits, own-agency, exception filter, @Public, @Roles
  services/<area>/               *.service.ts, ports.ts; index.ts is the area's public API
  repositories/<area>/           *.repository.ts, the SQL
  models/<area>/                 *.model.ts, the Drizzle tables the area owns
  policies/<area>/               *.policy.ts, pure business rules
  events/ listeners/ mail/ config/
  providers/                     every Nest *.module.ts, app.module.ts and the ports modules
  support/                       database, files, localization, queue, http, security (password hasher), llm (the language model port)
  console/                       command-line entry points (seed, e2e commands)
  database/                      migrations/ (drizzle-kit), seeders/ (<area>.seeder.ts)
apps/api/tests/                  feature/<area>/ (Testcontainers), unit/<area>/, support/
packages/ui/src/                 views/<area>/, components/, hooks/, view-models/ (*-model.ts), api/, map/, utils/, styles/
packages/contracts | packages/i18n | packages/config
docs/srs.md | docs/design/ | docs/progress.md | docs/decisions.md | docs/areas/<area>.md

## Architecture: modular monolith in layers (NFR-13)
Areas and the tables they OWN, in models/<area>/. Only the owner writes its tables.

| area          | SRS      | owns |
|---------------|----------|------|
| auth          | ACC      | users, sessions, invitations, password_reset_tokens |
| agency        | AGY      | agencies, agency_branding |
| admin         | ADM      | currencies, exchange_rates, settings, property_types, layouts, unit_levels, furnishing_types, unit_tags, amenity_categories, amenities, catalog_themes |
| content       | DAT      | developers, sales_contacts, areas, projects, project_verifications, media_files, payment_plans, payment_plan_milestones, units, unit_history, project_sales_contacts, project_amenities, unit_tag_links |
| explore       | MAP, FLT | none — reads through content's ProjectReadModel |
| projects      | PRJ, UNT | none — reads through content's ProjectReadModel |
| contacts      | CNT      | contact_reveals |
| catalog       | CAT      | catalogs, catalog_items, catalog_versions |
| favorites     | FAV      | favorites |
| assistant     | AIA      | none — reads through content's ProjectReadModel; the conversation's state is in Redis |
| audit         | ADM-08   | audit_logs |

Rules:
1. An area's public API is ONLY services/<area>/index.ts. Never import another area's other files.
2. Never read or write another area's tables; call its exported service
   (e.g. AgencyService, InvitationService, RatesReader, SettingsReader, SalesContactReader, ProjectReadModel).
3. Layers: controllers/ (HTTP only) -> services/ (use cases, transactions) -> repositories/ (SQL) -> models/ (tables).
   A layer never imports the one above it. Only repositories/<area>/ and the <area> seeder import models/<area>/.
   policies/ is pure TypeScript: no Nest, no Drizzle, no other layer. middleware/ reaches a service only through
   services/<area>/index.ts.
4. Cross-area side effects use in-process events in src/events, handled in src/listeners:
   AgencySuspended, MemberDeactivated, ProjectPublished, ProjectUnpublished.
5. support/ and config/ are infrastructure only and never import an area, middleware/ or providers/. Localization
   helpers there are pure functions; the latest exchange rate comes from admin's RatesReader.
6. eslint-plugin-boundaries enforces rules 1, 3 and 5 in CI, and tests/unit/architecture/area-graph.test.ts the
   one-way area graph (auth imports no other area; admin -> agency -> auth; content imports only admin).
   A violation fails the build.

## Data rules
- Reference design: docs/design/schema.sql (36 tables). The Drizzle schema must produce the same database.
- After pnpm db:generate, check that geography(...) types are not quoted in the new migration; drizzle-kit quotes them,
  so remove the quotes before it is applied. apps/api/tests/feature/database/migrations.test.ts fails if any remain.
- Money: Syrian pounds (SYP) in numeric(14,2); in TypeScript use decimal strings or decimal.js, never float math.
  Converted prices are display only; the SYP price is always shown next to them (BR-03).
  The US dollar is never seeded, offered, printed or used in tests (owner decision, D-04).
- Areas in m² only; there is no other area unit (BR-04).
- Times: timestamptz in UTC, shown in Asia/Damascus (UTC+3). Daily limits use the Syria calendar day (NFR-06).
- Market: Syria; areas are governorates and districts; the map opens on Damascus; the interface opens in Arabic.
- Bilingual fields *_ar / *_en; a missing translation falls back to the other language (FR-LOC-03).
- Versioned migrations only; never edit an applied migration. DB rules stay in SQL migrations:
  BR-02 plan total = 100, BR-16 append-only unit_history, unit price/status history trigger
  (reads the acting user from SET LOCAL reih.user_id).

## API conventions
- REST under /api/v1, plural nouns (/projects/:id/units), JSON bodies validated with zod.
- Errors: { "error": { "code": "UPPER_SNAKE", "message": "...", "details": {} } } with the right HTTP status;
  messages in ar/en by Accept-Language.
- Every endpoint declares @Roles(...); only auth endpoints are @Public(). Agency Admin has all Broker rights.
  Data is scoped to the user's agency, and catalogs/favorites to their owner (NFR-09, BR-12).
- Sessions: server-side, cookie reih_session (Secure, HttpOnly, SameSite=Lax), 8-hour idle timeout;
  CSRF token on every POST/PUT/PATCH/DELETE (SRS 3.3).
- Lists: ?page&pageSize (max 100) -> { items, total, page, pageSize }.
- A sales contact's phone, WhatsApp and email leave the API ONLY from POST /contacts/:id/reveal (FR-CNT-01).
- Brokers see only published projects (BR-08) and only media with a license (BR-14).

## Frontend conventions
- No hard-coded UI text: packages/i18n (ar, en). Switching language keeps the current screen.
- Every data view has loading, empty, and error-with-retry states (SRS 3.1, NFR-12, NFR-17).
- Keyboard usable, visible focus, WCAG 2.1 AA contrast (NFR-14).
- Forms: react-hook-form + the zod schemas from packages/contracts.
- Wrap numbers, units and Latin tokens inside Arabic text in <bdi dir="ltr"> (web and PDF).
- Dates are "9 تشرين الثاني 2026، 00:30" in Arabic and "9 Nov 2026, 00:30" in English, in Syria time. A date or a
  quarter holds words, so it goes in a plain <bdi>, which follows its own direction (web and PDF), never in
  <bdi dir="ltr">. Sort by the date itself, never by its text.
- Map snapshots for PDFs need preserveDrawingBuffer and a check that the image is not blank.

## Assistant (AIA, docs/plans/ai-assistant.md)
- The language model only turns a question into filters. Every price, name and count of an answer comes from the
  database, and the model's own text is never shown (BR-17).
- Only the masked text and the filters by name leave the server; the text of a question never reaches a log (NFR-18).
- `pnpm test`, `pnpm e2e` and CI use the fake provider. Never open or print `.env`; at most 200 real calls a day.

## Security (NFR-08, NFR-10)
Argon2id; rate limits on login, password reset and reveal; uploads checked by real file type and size;
SVG logos sanitized; files served by short-lived signed links; no secrets in the repo; .env.example has names only.

## Tests (NFR-09, NFR-13)
- Every endpoint: a test for an allowed role, a forbidden role (403), and another agency/owner.
- Every acceptance criterion and business rule has a test named with its ID,
  e.g. it('FR-CNT-01 no phone number before a reveal').
- policies/ code: unit tests (tests/unit/<area>/) without a database. Repositories and API: feature tests
  (tests/feature/<area>/) on Testcontainers.

## How to work in this repo
1. Read this file and the SRS sections named in the task before writing code.
2. Propose a short plan (files, endpoints, tables, tests) and wait for my approval.
3. Implement in small steps; run pnpm lint, pnpm typecheck and pnpm test until all pass.
4. Tick the finished IDs in docs/progress.md; record any decision in docs/decisions.md.
5. End with: what changed, how I can try it, what is left. Do not commit unless I ask.
- Touch only the areas named in the task.
- Should requirements wait until every Must passes (D-01), unless the task says otherwise.
- Demo data is fictional and self-made (D-02); never use GenieMap data or assets (BR-15).

## Design files (docs/design/)
- schema.sql — reference database, 36 tables (tested on PostgreSQL 16).
- architecture.svg — the adopted modular monolith diagram.
- erd.svg, db_1_accounts.svg, db_2_content.svg, db_3_broker_work.svg — ER diagrams.
- class_all.svg, class_4_services.svg, class_5_enums.svg — class names, services and enums.
- use-cases/uc_00 … uc_06 — use case diagrams (screens and permissions).
- REIH_Activity_Sequence_Diagrams.pdf — step-by-step flow of 10 use cases.

## Commands
pnpm dev | pnpm test | pnpm lint | pnpm typecheck | pnpm db:generate | pnpm db:migrate
pnpm db:seed | pnpm db:seed:admin | pnpm db:seed:demo | pnpm db:seed:load | docker compose up -d
