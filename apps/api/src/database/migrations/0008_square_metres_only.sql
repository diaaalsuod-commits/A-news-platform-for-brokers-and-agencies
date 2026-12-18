-- Phase S, step S4 (D-04, BR-04, FR-LOC-02): areas are in square metres only, written by hand. The
-- user's area unit, the catalog's area unit and their type are removed; every stored area is already
-- in m², so no value is converted. docs/design/schema.sql matches.
ALTER TABLE "users" DROP COLUMN "pref_area_unit";--> statement-breakpoint
ALTER TABLE "catalogs" DROP COLUMN "area_unit";--> statement-breakpoint
DROP TYPE "area_unit";
