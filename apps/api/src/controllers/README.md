# controllers

The HTTP layer: one folder per area, files named `*.controller.ts`.

**What goes here**

- Routes, HTTP status codes, response headers, and the role of every route: `@Roles(...)` or `@Public()`.
- Validation of params, query and body with `ZodValidationPipe` and a zod schema from `packages/contracts`.
- One call to a service.

**What must not**

- Business rules, SQL or transactions.
- Request and response types of its own: there is no `dto/` folder.
- An import of `repositories/` or `models/`.

**Example:** [contacts/contact.controller.ts](./contacts/contact.controller.ts): the reveal route: role, rate limit, validation, one service call.

**Enforced by:** `boundaries/dependencies` in [apps/api/eslint.config.mjs](../../eslint.config.mjs). A controller may import its own area's services and policies, another area's `services/<area>/index.ts`, `middleware/`, `support/` and `config/`.
