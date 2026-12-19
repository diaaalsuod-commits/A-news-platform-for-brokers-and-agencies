# policies

The business rules in pure TypeScript: one folder per area, files named `*.policy.ts`.

**What goes here**

- Functions that take facts and return a decision, with the ID of the rule in the comment.
- Numbers that are a business choice, such as a rate limit.

**What must not**

- NestJS, Drizzle, a database call or a Redis call.
- An import of any other layer. `support/localization` and `support/files/file-types.ts` are the two exceptions.

**Example:** [content/project.policy.ts](./content/project.policy.ts): `publishBlockers` lists every item a project lacks for publishing (FR-DAT-05).

**Enforced by:** `boundaries/dependencies` in [apps/api/eslint.config.mjs](../../eslint.config.mjs). It refuses `@nestjs/*`, `drizzle-orm` and the other layers here. Unit tests are in `apps/api/tests/unit/<area>/`.
