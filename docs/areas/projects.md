# projects

The area named `project-query` before the layered layout; its Nest module is still `ProjectQueryModule`.

**Purpose.** What a broker sees of one project: the project card, the list of its units and the unit
card, in the chosen language, currency and area unit (SRS 4.5 and 4.6: FR-PRJ, FR-UNT, UC-02.4 to
UC-02.7).

## Tables it owns

None. It reads through other areas' services, so it has no `models/projects/` and no
`repositories/projects/`.

## Endpoints

| Method and path                                 | Roles                    | What it does                               |
| ----------------------------------------------- | ------------------------ | ------------------------------------------ |
| `GET /api/v1/projects/:projectId`               | `broker`, `agency_admin` | The whole project card in one answer       |
| `GET /api/v1/projects/:projectId/units`         | `broker`, `agency_admin` | One page of its units, sorted and filtered |
| `GET /api/v1/projects/:projectId/units/:unitId` | `broker`, `agency_admin` | The unit card                              |

A draft, an archived and an unknown project all answer the same 404 (BR-08). No answer carries a sales
contact's phone, WhatsApp or email (FR-CNT-01): that is the `contacts` area's endpoint.

## Files

All paths are under `apps/api/`.

| Folder | Files | Role |
| --- | --- | --- |
| `src/controllers/projects/` | `project-query.controller.ts` | HTTP only: routes, roles, validation, language |
| `src/services/projects/` | `project-query.service.ts` | Reads everything on one database snapshot and builds the answer |
| `src/policies/projects/` | `display.policy.ts` | Prices and areas as shown: AED first, converted beside it (BR-03, BR-04) |
|  | `order.policy.ts` | The order of reference items (FR-ADM-04) |
| `src/providers/` | `project-query.module.ts` | Nest wiring: `ProjectQueryModule` |

## What it calls in other areas

Only through their public `services/<area>/index.ts`:

| Area      | Service                | Method                                                                     | Why                                                     |
| --------- | ---------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------- |
| `content` | `ProjectReadModel`     | `findPublished`, `unitSummary`, `listPublishedMedia`, `listPublishedPlans` | The project card                                        |
| `content` | `ProjectReadModel`     | `listPublishedUnits`, `findPublishedUnit`                                  | The units list and the unit card                        |
| `content` | `SalesContactReader`   | `listForProject`                                                           | The Seller tab: names, titles and languages, no numbers |
| `content` | `isStale` (a function) |                                                                            | Whether the last verification is too old                |
| `admin`   | `ReferenceDataReader`  | `findByIds`                                                                | Names of types, layouts, amenities and tags             |
| `admin`   | `RatesReader`          | `latest`                                                                   | BR-03: the rate of the display currency                 |
| `admin`   | `SettingsReader`       | `get`                                                                      | The stale-data threshold                                |

No other area calls this one, so it has no `services/projects/index.ts`; `app.module.ts` imports
`ProjectQueryModule` from `src/providers/project-query.module.ts`.

## One request through the files

A broker opens a project from the map: `GET /api/v1/projects/:projectId?currency=USD&areaUnit=sqft`.

1. The global guards in `middleware/guards.ts` check the session and the role.
2. `controllers/projects/project-query.controller.ts` validates the id and the display choices and reads the
   language from `Accept-Language`.
3. `services/projects/project-query.service.ts` opens one read snapshot (`DatabaseService.withSnapshot`), so the
   card shows one state of the database.
4. Inside it, the service asks `ProjectReadModel` for the project, its unit summary, licensed media and
   payment plans, `SalesContactReader` for the contacts, and `admin`'s readers for names, rate and
   settings.
5. `policies/projects/display.policy.ts` converts prices and areas, and `policies/projects/order.policy.ts` sorts
   the reference items.
6. The service signs the links of images and documents (`SignedUrls` of `support/files`) and returns the
   card.

## Tests

- `tests/unit/projects/display.policy.test.ts`: the conversions, without a database.
- `tests/feature/projects/project-query.e2e.test.ts`: the three endpoints, their roles and answers.
