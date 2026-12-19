# services

The use cases: one folder per area, files named `*.service.ts`.

**What goes here**

- The steps of a use case, in order, and the transaction around them.
- Calls to repositories and policies of the same area, and to other areas through their `index.ts`.
- `index.ts`: the public API of the area, the only file another area may import.
- `ports.ts`: what `auth` and `content` need from areas they may not import.

**What must not**

- SQL, or an import of `models/`.
- HTTP details such as cookies and headers. A failure is an `AppError` with a code and a status.
- An import of another area's other files, of `controllers/`, `middleware/` or `providers/`.

**Example:** [contacts/reveal-contact.service.ts](./contacts/reveal-contact.service.ts): asks two areas, applies the policy, logs the reveal, then returns the numbers.

**Enforced by:** `boundaries/dependencies` in [apps/api/eslint.config.mjs](../../eslint.config.mjs). The one-way graph between areas is also checked by [area-graph.test.ts](../../tests/unit/architecture/area-graph.test.ts).
