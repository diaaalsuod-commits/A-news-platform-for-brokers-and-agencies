# explore

**Purpose.** The broker's map: the published projects inside the visible area, the filters, the
"Show N projects" count and the search box (SRS 4.3 and 4.4: FR-MAP, FR-FLT, UC-02.1 to UC-02.3).

## Tables it owns

None. It reads projects only through `content`'s `ProjectReadModel`, which returns published projects
only (BR-08). That is why it has no `models/explore/` and no `repositories/explore/`.

## Endpoints

| Method and path                  | Roles                    | What it does                                              |
| -------------------------------- | ------------------------ | --------------------------------------------------------- |
| `GET /api/v1/map/projects`       | `broker`, `agency_admin` | The matching projects of the map's box, as GeoJSON        |
| `GET /api/v1/map/projects/count` | `broker`, `agency_admin` | How many projects match, before a filter is applied       |
| `GET /api/v1/map/filter-options` | `broker`, `agency_admin` | What the filters offer: areas, developers, types, layouts |
| `GET /api/v1/search?q=`          | `broker`, `agency_admin` | Suggestions by name; the text of `q` is never logged      |

## Files

All paths are under `apps/api/`.

| Folder | Files | Role |
| --- | --- | --- |
| `src/controllers/explore/` | `explore.controller.ts` | HTTP only: routes, roles, validation, language |
| `src/services/explore/` | `explore.service.ts` | Reads the rate, builds the criteria, shapes the answer |
| `src/policies/explore/` | `criteria.policy.ts` | Turns a query into criteria in SYP and m² (BR-03, BR-04, BR-09) |
| `src/providers/` | `explore.module.ts` | Nest wiring: `ExploreModule` |

## What it calls in other areas

Only through their public `services/<area>/index.ts`:

| Area      | Service               | Method                                                            | Why                                                      |
| --------- | --------------------- | ----------------------------------------------------------------- | -------------------------------------------------------- |
| `content` | `ProjectReadModel`    | `findInBounds`, `countInBounds`                                   | The projects of the box and their number                 |
| `content` | `ProjectReadModel`    | `listFilterAreas`, `listFilterDevelopers`, `usedUnitReferenceIds` | What the filters offer                                   |
| `content` | `ProjectReadModel`    | `suggest`                                                         | Search suggestions                                       |
| `admin`   | `RatesReader`         | `latest`                                                          | BR-03: converts a price typed in another currency to SYP |
| `admin`   | `ReferenceDataReader` | `listActive`, `findByIds`                                         | Names of property types and layouts                      |

No other area calls this one, so it has no `services/explore/index.ts`; `app.module.ts` imports
`ExploreModule` from `src/providers/explore.module.ts`.

## One request through the files

A broker moves the map with a price filter in EUR: `GET /api/v1/map/projects?bbox=…&priceMax=…&currency=EUR`.

1. The global guards in `middleware/guards.ts` check the session and the role.
2. `controllers/explore/explore.controller.ts` validates the query with the zod schema of
   `packages/contracts` and reads the language from `Accept-Language`.
3. `services/explore/explore.service.ts` asks `RatesReader` for the latest EUR rate. A currency that is not
   enabled answers 400 `CURRENCY_NOT_ENABLED`.
4. `policies/explore/criteria.policy.ts` converts the price to SYP, keeps the size in m² (the only area unit), and groups the unit
   filters.
5. The service calls `ProjectReadModel.findInBounds`; the SQL runs in `content`.
6. The service returns a GeoJSON `FeatureCollection` with each project's name in the caller's
   language, its lowest price in SYP, the total, and the price filter as it was applied.

## Tests

- `tests/unit/explore/criteria.policy.test.ts`: the conversions and filter groups, without a database.
- `tests/feature/explore/explore.e2e.test.ts`: the four endpoints, their roles and filters.
