# database

The history of the schema, and the first data.

**What goes here**

- `migrations/`: numbered SQL files, applied in order by `pnpm db:migrate`.
- `seeders/`: one `<area>.seeder.ts` per area that has first data, and the shared `seed-helpers.ts`.

**What must not**

- A change to a migration that was already applied. Write a new one.
- Table definitions (`models/`) or the connection (`support/database/`).
- A seeder that writes another area's tables.

**Example:** [migrations/0002_business_rules.sql](./migrations/0002_business_rules.sql): the triggers of BR-02 (a plan totals 100%) and BR-16 (unit history is append-only).

**Enforced by:** `boundaries/dependencies` in [apps/api/eslint.config.mjs](../../eslint.config.mjs) checks that a seeder imports only the models of its own area. No ESLint rule covers the SQL files; they are compared with `docs/design/schema.sql` by a test.
