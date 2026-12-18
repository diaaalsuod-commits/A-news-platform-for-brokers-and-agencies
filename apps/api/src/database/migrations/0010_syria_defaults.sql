-- Phase S, step S6 (D-04, FR-ACC-06, FR-CAT-03, FR-LOC-04), written by hand. New users and new catalogs
-- start in Arabic, and a new area belongs to Syria. Only the defaults change: a saved language stays, and
-- the areas of the old market in a development database go with the reseed of step S7.
ALTER TABLE "users" ALTER COLUMN "pref_language" SET DEFAULT 'ar';--> statement-breakpoint
ALTER TABLE "catalogs" ALTER COLUMN "language" SET DEFAULT 'ar';--> statement-breakpoint
ALTER TABLE "areas" ALTER COLUMN "country_code" SET DEFAULT 'SY';
