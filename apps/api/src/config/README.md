# config

The environment variables.

**What goes here**

- The zod schema of every variable, checked once at startup.
- The `ENV` token that gives the checked values to the rest of the API.

**What must not**

- Secrets or real values: they are in `.env`, and `.env.example` has names only (NFR-10).
- Settings the Platform Admin can change: they are in the `settings` table, read through `SettingsReader`.

**Example:** [env.schema.ts](./env.schema.ts): the schema, and an error that names the bad variables but never their values.

**Enforced by:** `boundaries/dependencies` in [apps/api/eslint.config.mjs](../../eslint.config.mjs). `config/` may import only `events/`, `mail/` and `support/`, never an area.
