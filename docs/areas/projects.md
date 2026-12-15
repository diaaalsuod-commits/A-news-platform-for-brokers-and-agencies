# project-query

**Purpose.** What a broker sees of one project: the project card, the list of its units and the unit
card, in the chosen language, currency and area unit (SRS 4.5 and 4.6: FR-PRJ, FR-UNT, UC-02.4 to
UC-02.7).

## Tables it owns

None. It reads through other modules' services, so there is no `models/schema/` and no
`models/repositories/` here.

## Endpoints

| Method and path                                 | Roles                    | What it does                               |
| ----------------------------------------------- | ------------------------ | ------------------------------------------ |
| `GET /api/v1/projects/:projectId`               | `broker`, `agency_admin` | The whole project card in one answer       |
| `GET /api/v1/projects/:projectId/units`         | `broker`, `agency_admin` | One page of its units, sorted and filtered |
| `GET /api/v1/projects/:projectId/units/:unitId` | `broker`, `agency_admin` | The unit card                              |

A draft, an archived and an unknown project all answer the same 404 (BR-08). No answer carries a sales
contact's phone, WhatsApp or email (FR-CNT-01): that is the `contact` module's endpoint.

## Folders

| Folder          | Files                         | Role                                                                     |
| --------------- | ----------------------------- | ------------------------------------------------------------------------ |
| `controllers/`  | `project-query.controller.ts` | HTTP only: routes, roles, validation, language                           |
| `services/`     | `project-query.service.ts`    | Reads everything on one database snapshot and builds the answer          |
| `models/rules/` | `display.rules.ts`            | Prices and areas as shown: AED first, converted beside it (BR-03, BR-04) |
|                 | `order.rules.ts`              | The order of reference items (FR-ADM-04)                                 |

## What it calls in other modules

Only through their `index.ts`:

| Module    | Service                | Method                                                                     | Why                                                     |
| --------- | ---------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------- |
| `content` | `ProjectReadModel`     | `findPublished`, `unitSummary`, `listPublishedMedia`, `listPublishedPlans` | The project card                                        |
| `content` | `ProjectReadModel`     | `listPublishedUnits`, `findPublishedUnit`                                  | The units list and the unit card                        |
| `content` | `SalesContactReader`   | `listForProject`                                                           | The Seller tab: names, titles and languages, no numbers |
| `content` | `isStale` (a function) |                                                                            | Whether the last verification is too old                |
| `admin`   | `ReferenceDataReader`  | `findByIds`                                                                | Names of types, layouts, amenities and tags             |
| `admin`   | `RatesReader`          | `latest`                                                                   | BR-03: the rate of the display currency                 |
| `admin`   | `SettingsReader`       | `get`                                                                      | The stale-data threshold                                |

No other module calls this one: `index.ts` exports only `ProjectQueryModule`.

## One request through the files

A broker opens a project from the map: `GET /api/v1/projects/:projectId?currency=USD&areaUnit=sqft`.

1. `identity`'s global guards check the session and the role.
2. `controllers/project-query.controller.ts` validates the id and the display choices and reads the
   language from `Accept-Language`.
3. `services/project-query.service.ts` opens one read snapshot (`DatabaseService.withSnapshot`), so the
   card shows one state of the database.
4. Inside it, the service asks `ProjectReadModel` for the project, its unit summary, licensed media and
   payment plans, `SalesContactReader` for the contacts, and `admin`'s readers for names, rate and
   settings.
5. `models/rules/display.rules.ts` converts prices and areas, and `models/rules/order.rules.ts` sorts
   the reference items.
6. The service signs the links of images and documents (`SignedUrls` of `shared/files`) and returns the
   card.

## Tests

- `models/rules/display.rules.test.ts`: the conversions, without a database.
- `apps/api/test/project-query.e2e.test.ts`: the three endpoints, their roles and answers.
