# identity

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

## Folders

| Folder                 | Files                                                                                      | Role                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| `controllers/`         | `auth.controller.ts`, `me.controller.ts`                                                   | HTTP only                                                      |
|                        | `guards.ts`                                                                                | The global guards: session, then CSRF, then role               |
|                        | `auth-cookies.ts`, `rate-limit-keys.ts`                                                    | The two cookies; what a rate limit counts by                   |
| `services/`            | `auth`, `session`, `activation`, `password`, `account`, `me` (`.service.ts`)               | The use cases of this module's endpoints                       |
|                        | `invitation.service.ts`, `user-directory.service.ts`                                       | The public services for other modules                          |
|                        | `account-links.service.ts`, `tokens.ts`                                                    | Links in emails; random tokens and their hashes                |
|                        | `ports.ts`                                                                                 | What identity needs from other modules                         |
| `services/listeners/`  | `session-termination.listener.ts`                                                          | Ends sessions after `AgencySuspended` and `MemberDeactivated`  |
| `models/rules/`        | `account`, `link`, `login`, `session` (`.policy.ts`); `roles`, `rate-limits` (`.rules.ts`) | The rules, in pure TypeScript                                  |
| `models/schema/`       | `identity.schema.ts`                                                                       | The tables in Drizzle                                          |
| `models/repositories/` | `user`, `session`, `invitation`, `password-reset`, `directory` (`.repository.ts`)          | The SQL                                                        |
| `models/security/`     | `password-hasher.ts`                                                                       | Argon2id: the stored form of a password                        |
| `models/seeds/`        | `identity.seed.ts`                                                                         | The first Platform Admin, the seed operator and the demo users |

## What it calls in other modules

It imports no other module, because `agency` and `admin` import it. What it needs is declared as ports
in `services/ports.ts` and bound in `src/identity-ports.module.ts`:

| Port                   | Bound to                   | Why                                                |
| ---------------------- | -------------------------- | -------------------------------------------------- |
| `AgencyStatusPort`     | `AgencyService` (`agency`) | BR-13: members of a suspended agency cannot log in |
| `IdentitySettingsPort` | `SettingsReader` (`admin`) | Invitation validity and the version of the terms   |
| `CurrencyPolicyPort`   | `RatesReader` (`admin`)    | FR-ACC-06: only an enabled display currency        |

Its own `UserDirectory` and `InvitationService` are used by `agency` and `admin`. `content` gets the
names of operators from `UserDirectory` through its own port (`src/content-ports.module.ts`).

## One request through the files

A broker logs in: `POST /api/v1/auth/login`.

1. The guards in `controllers/guards.ts` run first. The route is `@Public()`, so only the CSRF token is
   checked.
2. `controllers/auth.controller.ts` applies the limits of `models/rules/rate-limits.rules.ts`, validates
   the body and calls the service.
3. `services/auth.service.ts` finds the user through `models/repositories/user.repository.ts`.
   `models/rules/login.policy.ts` says whether the account is locked.
4. `models/security/password-hasher.ts` checks the password with Argon2id.
5. For an agency's member, `AgencyStatusPort` says whether the agency is active. Every refusal is the
   same 401 `INVALID_CREDENTIALS`.
6. `services/session.service.ts` creates a session through
   `models/repositories/session.repository.ts`.
7. `services/me.service.ts` reads the account, and the controller sets the `reih_session` cookie.

## Tests

- `models/rules/*.test.ts`, `services/*.test.ts` and `controllers/rate-limits.test.ts`: without a
  database.
- `apps/api/test/auth.e2e.test.ts` and `account.e2e.test.ts`: the endpoints.
- `apps/api/test/log-safety.e2e.test.ts` and `log-free-text.e2e.test.ts`: no personal data in the log.
