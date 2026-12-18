# admin

**Purpose.** What the Platform Admin sets up for the whole platform: agencies and staff, reference
data, display currencies with their exchange rates, and the platform settings (SRS 4.12: FR-ADM-01 to
FR-ADM-06, UC-06).

## Tables it owns

| Table                                                                       | What a row is                                             |
| --------------------------------------------------------------------------- | --------------------------------------------------------- |
| `currencies`, `exchange_rates`                                              | A display currency; one dated rate of it, in SYP per unit |
| `settings`                                                                  | The single row of platform settings                       |
| `property_types`, `layouts`, `unit_levels`, `furnishing_types`, `unit_tags` | One option of the units' reference lists                  |
| `amenity_categories`, `amenities`                                           | One amenity and its category                              |
| `catalog_themes`                                                            | One catalog design (used from Phase 7)                    |

Agencies belong to `agency`, and users and invitations to `auth`: their endpoints here call those
areas' services.

## Endpoints

All are for `platform_admin`, except the last one.

| Method and path                                                               | What it does                                     |
| ----------------------------------------------------------------------------- | ------------------------------------------------ |
| `GET`, `POST /api/v1/admin/agencies`; `GET`, `PATCH …/:id`                    | List, create, read and change agencies           |
| `POST /api/v1/admin/agencies/:id/suspend`, `…/reactivate`                     | Change an agency's status, with a reason         |
| `GET`, `POST /api/v1/admin/agencies/:id/invitations`                          | Its Agency Admin invitations; invite one         |
| `GET /api/v1/admin/staff`, `GET …/:id`, `POST …/invitations`                  | List and read staff; invite staff                |
| `PATCH /api/v1/admin/staff/:id/role`, `POST …/:id/deactivate`, `…/reactivate` | Change a staff account                           |
| `POST /api/v1/admin/invitations/:id/resend`, `…/cancel`                       | Resend or cancel an invitation                   |
| `GET`, `POST /api/v1/admin/reference/:kind`; `GET`, `PATCH`, `DELETE …/:id`   | Reference data of one kind                       |
| `GET /api/v1/admin/currencies`, `PATCH …/:code`                               | Currencies; enable or disable one                |
| `GET`, `POST /api/v1/admin/currencies/:code/rates`                            | Its rate history; add a dated rate               |
| `GET`, `PATCH /api/v1/admin/settings`                                         | The platform settings                            |
| `GET /api/v1/currencies`                                                      | The enabled currencies, for every logged-in role |

## Files

All paths are under `apps/api/`.

| Folder | Files | Role |
| --- | --- | --- |
| `src/controllers/admin/` | 7 `*.controller.ts` files, one per group of endpoints | HTTP only |
| `src/services/admin/` | `currency`, `reference-data`, `settings` (`.service.ts`) | The use cases of its own tables |
|  | `agency-onboarding.service.ts` | Invites an agency's admin, through `agency` and `auth` |
|  | `rates-reader`, `reference-data-reader`, `settings-reader` (`.service.ts`) | The public readers for the other areas |
|  | `index.ts` | The area's public API |
| `src/policies/admin/` | `rates.policy.ts`, `reference-kinds.policy.ts`, `list-order.policy.ts` | Exact decimal rates; the fields of each kind; the order of admin's lists (exported as `byListOrder`) |
| `src/repositories/admin/` | `admin-read`, `currency`, `reference-data`, `settings` (`.repository.ts`) | The SQL |
| `src/models/admin/` | `amenity`, `amenity-category`, `catalog-theme`, `currency`, `exchange-rate`, `furnishing-type`, `layout`, `property-type`, `settings`, `unit-level`, `unit-tag` (`.model.ts`) | One table in Drizzle per file |
|  | `lookup-columns.ts` | The columns of the four code-only reference tables |
| `src/database/seeders/` | `admin.seeder.ts` | Reference data and demo exchange rates |
| `src/providers/` | `admin.module.ts` | Nest wiring: `AdminModule` |

## What it calls in other areas

Only through their public `services/<area>/index.ts`:

| Area       | Service             | Why                                                        |
| ---------- | ------------------- | ---------------------------------------------------------- |
| `agency`   | `AgencyService`     | Lists, creates, changes, suspends and reactivates agencies |
| `auth`     | `UserDirectory`     | Staff accounts and an agency's open invitations            |
| `auth`     | `InvitationService` | Invites staff and Agency Admins, resends and cancels       |

Its own readers are used by `content`, `explore` and `projects`, and by `auth` through the
ports bound in `src/providers/identity-ports.module.ts`. `SettingsReader` and `RatesReader` must therefore never
depend on an `auth` service.

## One request through the files

The Platform Admin adds today's EUR rate: `POST /api/v1/admin/currencies/EUR/rates`.

1. The global guards in `middleware/guards.ts` check the session, the CSRF token and the role.
2. `controllers/admin/admin-currencies.controller.ts` validates the code and the body.
3. `services/admin/currency.service.ts` (`addRate`) finds the currency and refuses SYP, the base currency,
   and a future date.
4. `policies/admin/rates.policy.ts` checks the rate with decimal.js, never a float, and gives the start of
   its day in Syria.
5. `repositories/admin/currency.repository.ts` adds the row to `exchange_rates`
   (`models/admin/exchange-rate.model.ts`). Earlier rates stay as history.
6. The next price conversion reads it through `services/admin/rates-reader.service.ts`.

## Tests

- `tests/unit/admin/*.policy.test.ts`: the rules, without a database.
- `tests/feature/admin/admin-*.e2e.test.ts`: the endpoints, their roles and answers.
