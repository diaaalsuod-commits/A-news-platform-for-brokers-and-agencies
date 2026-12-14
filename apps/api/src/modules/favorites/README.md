# favorites

**Purpose.** The projects, units and developers a broker keeps in a personal list (SRS 4.9: FR-FAV-01).
It is a Should requirement, built only after every Must passes (D-01). **Today it holds only its database
table**: no endpoint, service or rule yet, so `controllers/`, `services/` and `models/rules/` are empty
(`.gitkeep`).

## Tables it owns

| Table       | What a row is                                      |
| ----------- | -------------------------------------------------- |
| `favorites` | One project, unit or developer that one user keeps |

## Endpoints

None yet.

## What it calls in other modules

Nothing yet. `index.ts` exports only `FavoritesModule`, which is empty.

## One request through the files

There is none to trace yet. `models/schema/favorites.schema.ts` defines the table in Drizzle, so the
migrations in `apps/api/drizzle/` create it.

## Tests

- `apps/api/test/schema.integration.test.ts`: the table matches `docs/design/schema.sql`.
