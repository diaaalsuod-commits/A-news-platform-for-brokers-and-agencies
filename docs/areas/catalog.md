# catalog

**Purpose.** The branded PDF catalogs a broker makes for a client (SRS 4.8: FR-CAT, UC-03). It is built
in Phase 7. **Today it holds only its database tables**: no endpoint, service or rule yet, so it has
only `src/models/catalog/catalog.model.ts` and `src/providers/catalog.module.ts`.

## Tables it owns

| Table              | What a row is             |
| ------------------ | ------------------------- |
| `catalogs`         | One catalog of one broker |
| `catalog_items`    | One project or unit in it |
| `catalog_versions` | One generated PDF of it   |

## Endpoints

None yet.

## What it calls in other areas

Nothing yet. It has no `services/catalog/index.ts`, and `CatalogModule` in `src/providers/catalog.module.ts` is
empty.

## One request through the files

There is none to trace yet. `models/catalog/catalog.model.ts` defines the tables in Drizzle, so the
migrations in `apps/api/src/database/migrations/` create them.

## Tests

- `tests/feature/database/schema.integration.test.ts`: the tables match `docs/design/schema.sql`.
