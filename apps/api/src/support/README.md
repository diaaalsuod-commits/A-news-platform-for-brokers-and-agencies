# support

Infrastructure that knows nothing about the areas.

**What goes here**

- `database/`: the connection, `withUser`, `withSnapshot`, column types, enums.
- `http/`: `AppError`, the zod pipe, safe logging, uploads.
- `files/`: storage, real file type checks, SVG cleaning, signed links.
- `localization/`, `queue/` and `security/`: display helpers, Redis and BullMQ, Argon2id.

**What must not**

- Anything that names an area or reads its tables.
- An import of an area, `middleware/` or `providers/`.

**Example:** [files/signed-urls.ts](./files/signed-urls.ts): makes and checks the short-lived download links.

**Enforced by:** `boundaries/dependencies` in [apps/api/eslint.config.mjs](../../eslint.config.mjs). `support/` may import only `support/` and `config/`.
