# explore

**Purpose.** The broker's map: the published projects inside the visible area, the filters, the
"Show N projects" count and the search box (SRS 4.3 and 4.4: FR-MAP, FR-FLT, UC-02.1 to UC-02.3).

## Tables it owns

None. It reads projects only through `content`'s `ProjectReadModel`, which returns published projects
only (BR-08). That is why there is no `models/schema/` and no `models/repositories/` here.

## Endpoints

| Method and path                  | Roles                    | What it does                                              |
| -------------------------------- | ------------------------ | --------------------------------------------------------- |
| `GET /api/v1/map/projects`       | `broker`, `agency_admin` | The matching projects of the map's box, as GeoJSON        |
| `GET /api/v1/map/projects/count` | `broker`, `agency_admin` | How many projects match, before a filter is applied       |
| `GET /api/v1/map/filter-options` | `broker`, `agency_admin` | What the filters offer: areas, developers, types, layouts |
| `GET /api/v1/search?q=`          | `broker`, `agency_admin` | Suggestions by name; the text of `q` is never logged      |

## Folders

| Folder          | Files                   | Role                                                            |
| --------------- | ----------------------- | --------------------------------------------------------------- |
| `controllers/`  | `explore.controller.ts` | HTTP only: routes, roles, validation, language                  |
| `services/`     | `explore.service.ts`    | Reads the rate, builds the criteria, shapes the answer          |
| `models/rules/` | `criteria.rules.ts`     | Turns a query into criteria in AED and m² (BR-03, BR-04, BR-09) |

## What it calls in other modules

Only through their `index.ts`:

| Module    | Service               | Method                                                            | Why                                                      |
| --------- | --------------------- | ----------------------------------------------------------------- | -------------------------------------------------------- |
| `content` | `ProjectReadModel`    | `findInBounds`, `countInBounds`                                   | The projects of the box and their number                 |
| `content` | `ProjectReadModel`    | `listFilterAreas`, `listFilterDevelopers`, `usedUnitReferenceIds` | What the filters offer                                   |
| `content` | `ProjectReadModel`    | `suggest`                                                         | Search suggestions                                       |
| `admin`   | `RatesReader`         | `latest`                                                          | BR-03: converts a price typed in another currency to AED |
| `admin`   | `ReferenceDataReader` | `listActive`, `findByIds`                                         | Names of property types and layouts                      |

No other module calls this one: `index.ts` exports only `ExploreModule`.

## One request through the files

A broker moves the map with a price filter in USD: `GET /api/v1/map/projects?bbox=…&priceMax=…&currency=USD`.

1. `identity`'s global guards check the session and the role.
2. `controllers/explore.controller.ts` validates the query with the zod schema of
   `packages/contracts` and reads the language from `Accept-Language`.
3. `services/explore.service.ts` asks `RatesReader` for the latest USD rate. A currency that is not
   enabled answers 400 `CURRENCY_NOT_ENABLED`.
4. `models/rules/criteria.rules.ts` converts the price to AED and the size to m², and groups the unit
   filters.
5. The service calls `ProjectReadModel.findInBounds`; the SQL runs in `content`.
6. The service returns a GeoJSON `FeatureCollection` with each project's name in the caller's
   language, its lowest price in AED, the total, and the price filter as it was applied.

## Tests

- `models/rules/criteria.rules.test.ts`: the conversions and filter groups, without a database.
- `apps/api/test/explore.e2e.test.ts`: the four endpoints, their roles and filters.
