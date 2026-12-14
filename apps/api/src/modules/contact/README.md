# contact

**Purpose.** Shows a broker the phone, WhatsApp and email of a project's sales contact, only when they
ask for it, and logs every time they do (SRS 4.7: FR-CNT-01, FR-CNT-03, BR-10, UC-02.8).

This module is the only one that returns those numbers. The project card, in `project-query`, shows a
contact's name, title and languages without them.

## Tables it owns

| Table             | What a row is                                                                |
| ----------------- | ---------------------------------------------------------------------------- |
| `contact_reveals` | One reveal: user, agency, contact, project and time (kept 12 months, NFR-11) |

## Endpoints

| Method and path                           | Roles                    | What it does                            |
| ----------------------------------------- | ------------------------ | --------------------------------------- |
| `POST /api/v1/contacts/:contactId/reveal` | `broker`, `agency_admin` | Returns the numbers and logs the reveal |

The body is `{ projectId }`. The user and the agency come from the session, never from the body.

## Folders

| Folder                 | Files                          | Role                                               |
| ---------------------- | ------------------------------ | -------------------------------------------------- |
| `controllers/`         | `contact.controller.ts`        | HTTP only: route, roles, rate limit, validation    |
| `services/`            | `reveal-contact.service.ts`    | The use case, step by step                         |
| `models/rules/`        | `reveal.policy.ts`             | BR-10: why a reveal is refused, in pure TypeScript |
|                        | `rate-limits.rules.ts`         | NFR-08: 20 reveals per user in 15 minutes          |
| `models/schema/`       | `contact.schema.ts`            | The `contact_reveals` table in Drizzle             |
| `models/repositories/` | `contact-reveal.repository.ts` | Writes a row to `contact_reveals`                  |

There is no `dto/` folder: the request and response shapes are zod schemas in
`packages/contracts/src/contact.ts`, shared with the web apps.

## What it calls in other modules

Only through their `index.ts`:

| Module    | Service              | Method                                 | Why                                                                                  |
| --------- | -------------------- | -------------------------------------- | ------------------------------------------------------------------------------------ |
| `agency`  | `AgencyService`      | `isActive(agencyId)`                   | BR-10: only users of an active agency may reveal                                     |
| `content` | `SalesContactReader` | `findForProject(contactId, projectId)` | The contact with its numbers, if it is active and assigned to this published project |

No other module calls this one: `index.ts` exports only `ContactModule`.

## One request through the files

A broker selects "Reveal" on a sales contact: `POST /api/v1/contacts/:contactId/reveal`.

1. `identity`'s global guards check the session, the CSRF token and the role before this module runs.
2. `controllers/contact.controller.ts` applies the rate limit of `models/rules/rate-limits.rules.ts`,
   validates the id and the body, and calls the service. Without Redis it answers 503 and reveals
   nothing.
3. `services/reveal-contact.service.ts` asks `AgencyService` whether the agency is active and
   `SalesContactReader` for the contact.
4. `models/rules/reveal.policy.ts` decides. A refusal is 403 `AGENCY_SUSPENDED` or
   `CONTACT_NOT_AVAILABLE`, and writes no row.
5. `models/repositories/contact-reveal.repository.ts` adds the row to `contact_reveals`, the table of
   `models/schema/contact.schema.ts`. If the row cannot be written, the request fails and no number is
   returned.
6. The service returns the numbers, and the controller sends them with `Cache-Control: no-store`.

## Tests

- `models/rules/reveal.policy.test.ts`: the rule, without a database.
- `controllers/contact.controller.test.ts`: the rate limit the endpoint declares.
- `apps/api/test/contact-reveal.e2e.test.ts`: the endpoint, its roles, refusals and log.
- `apps/api/test/contact-numbers-guard.e2e.test.ts`: no other answer a broker can get has a number.
