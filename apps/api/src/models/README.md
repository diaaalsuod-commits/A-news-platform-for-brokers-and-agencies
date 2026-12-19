# models

The tables: one folder per owner area, files named `*.model.ts`, written with Drizzle.

**What goes here**

- Columns, keys, indexes and checks of the tables the area owns.
- Enums and shared column types come from `support/database`.

**What must not**

- Queries or logic.
- An import of another area's model. A foreign key to another area uses `support/database/fk-targets.ts`.
- A table in any other file or folder: `apps/api/drizzle.config.ts` would not find it, and `pnpm db:generate` would write a migration that drops it.

**Example:** [contacts/contact-reveal.model.ts](./contacts/contact-reveal.model.ts): the `contact_reveals` table with its four foreign keys.

**Enforced by:** `boundaries/dependencies` in [apps/api/eslint.config.mjs](../../eslint.config.mjs). Only `repositories/<area>/` and the `<area>` seeder may import `models/<area>/`.
