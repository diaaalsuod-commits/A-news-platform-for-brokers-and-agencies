# auth

The area named `identity` before the layered layout; its Nest module is still `IdentityModule`.

**Purpose.** Who the user is and what they may do: invitations, activation, login, sessions, passwords,
the user's own account, and the guards that protect every endpoint (SRS 4.1: FR-ACC-01 to FR-ACC-06,
UC-01; NFR-08, NFR-09).

## Tables it owns

| Table                   | What a row is                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------- |
| `users`                 | One account: email, role, agency, profile, preferences and the Argon2id password hash |
| `sessions`              | One login; only the SHA-256 of its token is stored                                    |
| `invitations`           | One invitation link                                                                   |
| `password_reset_tokens` | One password reset link, valid for 60 minutes                                         |

## Endpoints

| Method and path                         | Who        | What it does                                     |
| --------------------------------------- | ---------- | ------------------------------------------------ |
| `GET /api/v1/auth/csrf`                 | public     | Gives the CSRF token                             |
| `POST /api/v1/auth/login`, `…/logout`   | public     | Starts or ends a session                         |
| `GET /api/v1/auth/invitations/:token`   | public     | Whether an invitation link still works           |
| `POST /api/v1/auth/activate`            | public     | Activates an invited account                     |
| `POST /api/v1/auth/forgot`, `…/reset`   | public     | Asks for a reset link; sets a new password       |
| `GET`, `PATCH /api/v1/me`               | every role | Reads or changes the caller's own profile        |
| `PATCH /api/v1/me/preferences`          | every role | Language, currency and area unit                 |
| `POST /api/v1/me/password`              | every role | Changes the password and ends the other sessions |
| `GET`, `PUT`, `DELETE /api/v1/me/photo` | every role | The caller's own photo                           |

## Files

All paths are under `apps/api/`.

| Folder | Files | Role |
| --- | --- | --- |
| `src/controllers/auth/` | `auth.controller.ts`, `me.controller.ts` | HTTP only |
| `src/middleware/` | `guards.ts` | The global guards: session, then CSRF, then role |
|  | `auth-cookies.ts`, `rate-limit-keys.ts` | The two cookies; what a rate limit counts by |
| `src/services/auth/` | `auth`, `session`, `activation`, `password`, `account`, `me` (`.service.ts`) | The use cases of this area's endpoints |
|  | `invitation.service.ts`, `user-directory.service.ts` | The public services for other areas |
|  | `account-links.service.ts`, `tokens.ts` | Links in emails; random tokens and their hashes |
|  | `ports.ts` | What auth needs from other areas |
|  | `index.ts` | The area's public API, also for `middleware/` and `listeners/` |
| `src/listeners/` | `session-termination.listener.ts` | Ends sessions after `AgencySuspended` and `MemberDeactivated` |
| `src/policies/auth/` | `account`, `link`, `login`, `session`, `roles`, `rate-limits` (`.policy.ts`) | The rules, in pure TypeScript |
| `src/repositories/auth/` | `user`, `session`, `invitation`, `password-reset`, `directory` (`.repository.ts`) | The SQL |
| `src/models/auth/` | `user.model.ts` | The tables in Drizzle |
| `src/support/security/` | `password-hasher.ts` | Argon2id: the stored form of a password |
| `src/database/seeders/` | `auth.seeder.ts` | The first Platform Admin, the seed operator and the demo users |
| `src/providers/` | `identity.module.ts`, `identity-ports.module.ts` | Nest wiring: `IdentityModule`; the binding of auth's ports |

## What it calls in other areas

It imports no other area, because `agency` and `admin` import it. What it needs is declared as ports
in `services/auth/ports.ts` and bound in `src/providers/identity-ports.module.ts`:

| Port                   | Bound to                   | Why                                                |
| ---------------------- | -------------------------- | -------------------------------------------------- |
| `AgencyStatusPort`     | `AgencyService` (`agency`) | BR-13: members of a suspended agency cannot log in |
| `IdentitySettingsPort` | `SettingsReader` (`admin`) | Invitation validity and the version of the terms   |
| `CurrencyPolicyPort`   | `RatesReader` (`admin`)    | FR-ACC-06: only an enabled display currency        |

Its own `UserDirectory` and `InvitationService` are used by `agency` and `admin`. `content` gets the
names of operators from `UserDirectory` through its own port (`src/providers/content-ports.module.ts`). `catalog` reads
the broker's own profile and preferences with `UserDirectory.catalogProfile` (FR-CAT-04, FR-ACC-05).

## One request through the files

A broker logs in: `POST /api/v1/auth/login`.

1. The guards in `middleware/guards.ts` run first. The route is `@Public()`, so only the CSRF token is
   checked.
2. `controllers/auth/auth.controller.ts` applies the limits of `policies/auth/rate-limits.policy.ts`, validates
   the body and calls the service.
3. `services/auth/auth.service.ts` finds the user through `repositories/auth/user.repository.ts`.
   `policies/auth/login.policy.ts` says whether the account is locked.
4. `support/security/password-hasher.ts` checks the password with Argon2id.
5. For an agency's member, `AgencyStatusPort` says whether the agency is active. Every refusal is the
   same 401 `INVALID_CREDENTIALS`.
6. `services/auth/session.service.ts` creates a session through
   `repositories/auth/session.repository.ts`.
7. `services/auth/me.service.ts` reads the account, and the controller sets the `reih_session` cookie.

## Tests

- `tests/unit/auth/*.policy.test.ts`, `tests/unit/auth/*.service.test.ts` and `tests/unit/auth/rate-limits.test.ts`: without a
  database.
- `tests/feature/auth/auth.e2e.test.ts` and `account.e2e.test.ts`: the endpoints.
- `tests/feature/support/log-safety.e2e.test.ts` and `log-free-text.e2e.test.ts`: no personal data in the log.
