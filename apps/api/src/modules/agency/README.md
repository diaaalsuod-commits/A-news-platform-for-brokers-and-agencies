# agency

**Purpose.** The brokerage agencies: their status, their branding, and the team an Agency Admin manages
(SRS 4.2: FR-AGY-01 to FR-AGY-04, UC-04; the agency records of FR-ADM-01 and FR-ADM-02).

## Tables it owns

| Table             | What a row is                                                       |
| ----------------- | ------------------------------------------------------------------- |
| `agencies`        | One agency: names, trade license number, contact details and status |
| `agency_branding` | Its branding: marketing name, colors, contact details and logo      |

Users and invitations are `identity`'s tables, so the team screens go through `identity`'s services.

## Endpoints

The agency always comes from the session, never from the request (NFR-09).

| Method and path                                          | Roles                    | What it does                          |
| -------------------------------------------------------- | ------------------------ | ------------------------------------- |
| `GET /api/v1/agency/branding`                            | `broker`, `agency_admin` | The agency's branding                 |
| `PUT /api/v1/agency/branding`                            | `agency_admin`           | Replaces it                           |
| `GET /api/v1/agency/branding/logo`                       | `broker`, `agency_admin` | The logo file                         |
| `PUT /api/v1/agency/branding/logo`                       | `agency_admin`           | Uploads a PNG or SVG logo, up to 2 MB |
| `DELETE /api/v1/agency/branding/logo`                    | `agency_admin`           | Removes it                            |
| `GET /api/v1/agency/members`, `GET …/members/:id`        | `agency_admin`           | The team                              |
| `PATCH /api/v1/agency/members/:id/role`                  | `agency_admin`           | Broker or Agency Admin                |
| `PATCH /api/v1/agency/members/:id/status`                | `agency_admin`           | Deactivates or reactivates a member   |
| `GET`, `POST /api/v1/agency/invitations`                 | `agency_admin`           | Pending invitations; invite a member  |
| `POST /api/v1/agency/invitations/:id/resend`, `…/cancel` | `agency_admin`           | Resend or cancel one                  |

The Platform Admin's endpoints for agencies are in `admin` (`/admin/agencies`) and call this module's
`AgencyService`.

## Folders

| Folder                 | Files                                                                        | Role                                                             |
| ---------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `controllers/`         | `agency-branding`, `agency-members`, `agency-invitations` (`.controller.ts`) | HTTP only                                                        |
|                        | `own-agency.ts`                                                              | The caller's agency id, from the session                         |
| `services/`            | `agency.service.ts`                                                          | Agencies, their status and branding: the module's public service |
|                        | `agency-members.service.ts`                                                  | The team, through `identity`                                     |
| `models/rules/`        | `agency-status.rules.ts`, `branding.rules.ts`                                | Status changes; default colors and the logo's URL                |
| `models/schema/`       | `agency.schema.ts`                                                           | The two tables in Drizzle                                        |
| `models/repositories/` | `agency.repository.ts`, `branding.repository.ts`                             | The SQL of the two tables                                        |
| `models/seeds/`        | `agency.seed.ts`                                                             | Fictional demo agencies (D-02)                                   |

## What it calls in other modules

Only through their `index.ts`:

| Module     | Service             | Why                                                                          |
| ---------- | ------------------- | ---------------------------------------------------------------------------- |
| `identity` | `UserDirectory`     | Lists members, changes a role or a status, always inside the caller's agency |
| `identity` | `InvitationService` | Invites a member, resends and cancels                                        |

Only `AgencyMembersService` uses them. `AgencyService` must not, because `identity` itself needs it: it
is bound to `identity`'s `AgencyStatusPort` in `src/identity-ports.module.ts`.

`AgencyService` is used by `admin` (agency records), `contact` (BR-10) and, through that port,
`identity` (BR-13). Suspending an agency publishes the event `AgencySuspended`, and `identity` ends its
members' sessions.

## One request through the files

An Agency Admin saves new colors: `PUT /api/v1/agency/branding`.

1. `identity`'s global guards check the session, the CSRF token and the role.
2. `controllers/agency-branding.controller.ts` validates the body, and `controllers/own-agency.ts`
   takes the agency id from the session.
3. `services/agency.service.ts` (`updateBranding`) has `models/rules/branding.rules.ts` write the
   colors in upper case.
4. `models/repositories/branding.repository.ts` saves the row of `agency_branding`
   (`models/schema/agency.schema.ts`).
5. The service reads the branding again and returns it.

## Tests

- `models/rules/*.rules.test.ts` and `services/agency.service.test.ts`: without a database.
- `apps/api/test/agency-access.e2e.test.ts`, `agency-branding.e2e.test.ts`,
  `agency-members.e2e.test.ts`: the endpoints, roles and the limits between agencies.
