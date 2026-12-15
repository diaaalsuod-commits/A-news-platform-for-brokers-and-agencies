# favorites

**Purpose.** The projects, units and developers a broker keeps in a personal list (SRS 4.9: FR-FAV-01).
It is a Should requirement, built only after every Must passes (D-01). **Today it holds only its database
table**: no endpoint, service or rule yet, so it has only `src/models/favorites/favorite.model.ts` and
`src/providers/favorites.module.ts`.

## Tables it owns

| Table       | What a row is                                      |
| ----------- | -------------------------------------------------- |
| `favorites` | One project, unit or developer that one user keeps |

## Endpoints

None yet.

## What it calls in other areas

Nothing yet. It has no `services/favorites/index.ts`, and `FavoritesModule` in
`src/providers/favorites.module.ts` is empty.

## One request through the files

There is none to trace yet. `models/favorites/favorite.model.ts` defines the table in Drizzle, so the
migrations in `apps/api/src/database/migrations/` create it.

## Tests

- `tests/feature/database/schema.integration.test.ts`: the table matches `docs/design/schema.sql`.
