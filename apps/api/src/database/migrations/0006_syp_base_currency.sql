-- Phase S, step S2c (D-04, BR-03, FR-LOC-01): the base currency becomes the Syrian pound (SYP), written
-- by hand. SYP takes the place of the row migration 0002 inserted for AED: users and catalogs that
-- show AED move to SYP, both defaults name SYP, and the AED row is removed (the admin seeder adds AED
-- back as an ordinary display currency, disabled until the Platform Admin enables it). AED was the
-- base currency, so no exchange rate can name it (BASE_CURRENCY_FIXED); if one did, the DELETE fails.
-- Amounts are not converted: there is no production data, and the development data is reseeded.
-- docs/design/schema.sql matches.
INSERT INTO currencies (code, symbol, name_ar, name_en, is_enabled) VALUES ('SYP', 'ل.س', 'ليرة سورية', 'Syrian Pound', true);--> statement-breakpoint
UPDATE users SET pref_currency = 'SYP' WHERE pref_currency = 'AED';--> statement-breakpoint
UPDATE catalogs SET currency_code = 'SYP' WHERE currency_code = 'AED';--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "pref_currency" SET DEFAULT 'SYP';--> statement-breakpoint
ALTER TABLE "catalogs" ALTER COLUMN "currency_code" SET DEFAULT 'SYP';--> statement-breakpoint
DELETE FROM currencies WHERE code = 'AED';
