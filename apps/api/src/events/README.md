# events

The in-process events between areas.

**What goes here**

- The four events: `AgencySuspended`, `MemberDeactivated`, `ProjectPublished`, `ProjectUnpublished`.
- `EventBus`, which publishes them, and `@OnDomainEvent`, which subscribes to them.

**What must not**

- The reaction to an event: it belongs in `listeners/`.
- Data beyond ids. A listener reads what it needs.

**Example:** [domain-events.ts](./domain-events.ts): the four event classes.

**Enforced by:** `boundaries/dependencies` in [apps/api/eslint.config.mjs](../../eslint.config.mjs). `events/` may import only `config/`, `mail/` and `support/`, never an area.
