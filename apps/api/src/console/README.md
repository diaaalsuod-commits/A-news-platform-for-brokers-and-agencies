# console

The commands run from a terminal, not over HTTP.

**What goes here**

- The seed commands behind `pnpm db:seed`, `db:seed:admin`, `db:seed:demo` and `db:seed:load`.
- The helpers of the e2e tests.
- The guards that refuse a command in the wrong place, such as production.

**What must not**

- The data itself: it is in `database/seeders/`.
- An import of `models/`.

**Example:** [seed.ts](./seed.ts): reads the command name, runs it, and prints one clear line when it is refused.

**Enforced by:** `boundaries/dependencies` in [apps/api/eslint.config.mjs](../../eslint.config.mjs). A command may import any layer except `models/`.
