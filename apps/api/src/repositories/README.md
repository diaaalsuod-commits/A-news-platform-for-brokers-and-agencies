# repositories

The SQL: one folder per area, files named `*.repository.ts`.

**What goes here**

- Drizzle queries on the tables the area owns, and row locks such as `FOR UPDATE`.
- The mapping from a database row to a plain object.

**What must not**

- Another area's tables. Call that area's service instead.
- Business decisions: a repository returns facts, and a policy decides.
- An import of `services/`, `controllers/`, `middleware/` or `providers/`.

**Example:** [contacts/contact-reveal.repository.ts](./contacts/contact-reveal.repository.ts): inserts one row in `contact_reveals` and returns its time.

**Enforced by:** `boundaries/dependencies` in [apps/api/eslint.config.mjs](../../eslint.config.mjs). A repository may import only the models and policies of its own area, `support/` and `config/`.
