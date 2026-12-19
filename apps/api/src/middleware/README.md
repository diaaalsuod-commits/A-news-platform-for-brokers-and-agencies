# middleware

What runs around every request, whatever the area.

**What goes here**

- The three global guards (session, CSRF token, role), the rate limit and the exception filter.
- The decorators `@Public()` and `@Roles(...)`, the auth cookies, and `ownAgency`.

**What must not**

- The rules of one use case: they belong in `policies/`.
- An import of a repository, a model, or a service file other than `services/<area>/index.ts`.

**Example:** [guards.ts](./guards.ts): `AuthGuard`, `CsrfGuard` and `RolesGuard`, in the order they run.

**Enforced by:** `boundaries/dependencies` in [apps/api/eslint.config.mjs](../../eslint.config.mjs). One exception is written there: `rate-limit.ts` may import `providers/redis.module.ts`.
