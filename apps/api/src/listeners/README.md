# listeners

What happens in one area because of an event in another.

**What goes here**

- Methods marked `@OnDomainEvent(...)` that call the public service of an area.

**What must not**

- Business rules or SQL.
- An import of a service file other than `services/<area>/index.ts`, or of a model or repository.

**Example:** [session-termination.listener.ts](./session-termination.listener.ts): ends the sessions of a suspended agency's members and of a deactivated member.

**Enforced by:** `boundaries/dependencies` in [apps/api/eslint.config.mjs](../../eslint.config.mjs). A listener may import only `events/`, `services/<area>/index.ts`, `support/` and `config/`.
