# providers

The NestJS wiring: every `*.module.ts` file, and nothing else.

**What goes here**

- One module per area, which lists its controllers, services and repositories.
- Modules of the infrastructure: config, database, Redis, queue, files, mail, events.
- `app.module.ts`, which imports them all.
- `identity-ports.module.ts` and `content-ports.module.ts`, which bind the ports of `auth` and `content`.

**What must not**

- Logic, queries or rules. A module only says what is connected to what.

**Example:** [contact.module.ts](./contact.module.ts): connects the `contacts` area to `agency` and `content`.

**Enforced by:** `boundaries/dependencies` in [apps/api/eslint.config.mjs](../../eslint.config.mjs) lets this folder import any layer, and stops the area layers and `support/` from importing it.
