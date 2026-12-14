# admin

**Purpose.** What the Platform Admin sets up for the whole platform: agencies and staff, reference
data, display currencies with their exchange rates, and the platform settings (SRS 4.12: FR-ADM-01 to
FR-ADM-06, UC-06).

## Tables it owns

| Table                                                                       | What a row is                                             |
| --------------------------------------------------------------------------- | --------------------------------------------------------- |
| `currencies`, `exchange_rates`                                              | A display currency; one dated rate of it, in AED per unit |
| `settings`                                                                  | The single row of platform settings                       |
| `property_types`, `layouts`, `unit_levels`, `furnishing_types`, `unit_tags` | One option of the units' reference lists                  |
| `amenity_categories`, `amenities`                                           | One amenity and its category                              |
| `catalog_themes`                                                            | One catalog design (used from Phase 7)                    |

Agencies belong to `agency`, and users and invitations to `identity`: their endpoints here call those
modules' services.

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

## Folders

| Folder                 | Files                                                                      | Role                                                       |
| ---------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `controllers/`         | 7 `*.controller.ts` files, one per group of endpoints                      | HTTP only                                                  |
| `services/`            | `currency`, `reference-data`, `settings` (`.service.ts`)                   | The use cases of its own tables                            |
|                        | `agency-onboarding.service.ts`                                             | Invites an agency's admin, through `agency` and `identity` |
|                        | `rates-reader`, `reference-data-reader`, `settings-reader` (`.service.ts`) | The public readers for the other modules                   |
| `models/rules/`        | `rates.rules.ts`, `reference-kinds.rules.ts`                               | Exact decimal rates; the fields of each kind               |
| `models/schema/`       | `admin.schema.ts`                                                          | The tables in Drizzle                                      |
| `models/repositories/` | `admin-read`, `currency`, `reference-data`, `settings` (`.repository.ts`)  | The SQL                                                    |
| `models/seeds/`        | `admin.seed.ts`                                                            | Reference data and demo exchange rates                     |

## What it calls in other modules

Only through their `index.ts`:

| Module     | Service             | Why                                                        |
| ---------- | ------------------- | ---------------------------------------------------------- |
| `agency`   | `AgencyService`     | Lists, creates, changes, suspends and reactivates agencies |
| `identity` | `UserDirectory`     | Staff accounts and an agency's open invitations            |
| `identity` | `InvitationService` | Invites staff and Agency Admins, resends and cancels       |

Its own readers are used by `content`, `explore` and `project-query`, and by `identity` through the
ports bound in `src/identity-ports.module.ts`. `SettingsReader` and `RatesReader` must therefore never
depend on an `identity` service.

## One request through the files

The Platform Admin adds today's USD rate: `POST /api/v1/admin/currencies/USD/rates`.

1. `identity`'s global guards check the session, the CSRF token and the role.
2. `controllers/admin-currencies.controller.ts` validates the code and the body.
3. `services/currency.service.ts` (`addRate`) finds the currency and refuses AED, whose rate is fixed,
   and a future date.
4. `models/rules/rates.rules.ts` checks the rate with decimal.js, never a float, and gives the start of
   its UAE day.
5. `models/repositories/currency.repository.ts` adds the row to `exchange_rates`
   (`models/schema/admin.schema.ts`). Earlier rates stay as history.
6. The next price conversion reads it through `services/rates-reader.service.ts`.

## Tests

- `models/rules/*.rules.test.ts`: the rules, without a database.
- `apps/api/test/admin-*.e2e.test.ts`: the endpoints, their roles and answers.
