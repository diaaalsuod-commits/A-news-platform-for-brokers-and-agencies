# catalog

**Purpose.** The branded PDF catalogs a broker makes for a client (SRS 4.8: FR-CAT, UC-03). It is built
in Phase 7. **Today it holds only its database tables**: no endpoint, service or rule yet, so
`controllers/`, `services/` and `models/rules/` are empty (`.gitkeep`).

## Tables it owns

| Table              | What a row is             |
| ------------------ | ------------------------- |
| `catalogs`         | One catalog of one broker |
| `catalog_items`    | One project or unit in it |
| `catalog_versions` | One generated PDF of it   |

## Endpoints

None yet.

## What it calls in other modules

Nothing yet. `index.ts` exports only `CatalogModule`, which is empty.

## One request through the files

There is none to trace yet. `models/schema/catalog.schema.ts` defines the tables in Drizzle, so the
migrations in `apps/api/drizzle/` create them.

## Tests

- `apps/api/test/schema.integration.test.ts`: the tables match `docs/design/schema.sql`.
