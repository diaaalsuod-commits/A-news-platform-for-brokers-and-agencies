# contacts

**Purpose.** Shows a broker the phone, WhatsApp and email of a project's sales contact, only when they
ask for it, and logs every time they do (SRS 4.7: FR-CNT-01, FR-CNT-03, BR-10, UC-02.8).

This area is the only one that returns those numbers. The project card, in `projects`, shows a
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

## Files

All paths are under `apps/api/`.

| File                                                      | Role                                               |
| --------------------------------------------------------- | -------------------------------------------------- |
| `src/controllers/contacts/contact.controller.ts`          | HTTP only: route, roles, rate limit, validation    |
| `src/services/contacts/reveal-contact.service.ts`         | The use case, step by step                         |
| `src/policies/contacts/reveal.policy.ts`                  | BR-10: why a reveal is refused, in pure TypeScript |
| `src/policies/contacts/rate-limits.policy.ts`             | NFR-08: 20 reveals per user in 15 minutes          |
| `src/models/contacts/contact-reveal.model.ts`             | The `contact_reveals` table in Drizzle             |
| `src/repositories/contacts/contact-reveal.repository.ts`  | Writes a row to `contact_reveals`                  |
| `src/providers/contact.module.ts`                         | Nest wiring: `ContactModule`                       |

There is no `dto/` folder: the request and response shapes are zod schemas in
`packages/contracts/src/contact.ts`, shared with the web apps.

## What it calls in other areas

Only through their public `index.ts` (until they move: `src/modules/<module>/index.ts`):

| Area      | Service              | Method                                 | Why                                                                                  |
| --------- | -------------------- | -------------------------------------- | ------------------------------------------------------------------------------------ |
| `agency`  | `AgencyService`      | `isActive(agencyId)`                   | BR-10: only users of an active agency may reveal                                     |
| `content` | `SalesContactReader` | `findForProject(contactId, projectId)` | The contact with its numbers, if it is active and assigned to this published project |

No other area calls this one, so it has no `services/contacts/index.ts`; `app.module.ts` imports
`ContactModule` from `src/providers/contact.module.ts`.

## One request through the files

A broker selects "Reveal" on a sales contact: `POST /api/v1/contacts/:contactId/reveal`.

1. The global guards of `auth` check the session, the CSRF token and the role before this area runs.
2. `controllers/contacts/contact.controller.ts` applies the rate limit of
   `policies/contacts/rate-limits.policy.ts`,
   validates the id and the body, and calls the service. Without Redis it answers 503 and reveals
   nothing.
3. `services/contacts/reveal-contact.service.ts` asks `AgencyService` whether the agency is active and
   `SalesContactReader` for the contact.
4. `policies/contacts/reveal.policy.ts` decides. A refusal is 403 `AGENCY_SUSPENDED` or
   `CONTACT_NOT_AVAILABLE`, and writes no row.
5. `repositories/contacts/contact-reveal.repository.ts` adds the row to `contact_reveals`, the table
   of `models/contacts/contact-reveal.model.ts`. If the row cannot be written, the request fails and no number is
   returned.
6. The service returns the numbers, and the controller sends them with `Cache-Control: no-store`.

## Tests

- `tests/unit/contacts/reveal.policy.test.ts`: the rule, without a database.
- `tests/unit/contacts/contact.controller.test.ts`: the rate limit the endpoint declares.
- `tests/feature/contacts/contact-reveal.e2e.test.ts`: the endpoint, its roles, refusals and log.
- `tests/feature/contacts/contact-numbers-guard.e2e.test.ts`: no other answer a broker can get has a number.
