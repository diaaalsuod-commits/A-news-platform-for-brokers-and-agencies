-- Phase S, step S2a (D-04, BR-03): the money columns are named after the base currency, SYP. Pure
-- renames, written by hand: no value changes here (migration 0006 moves the base currency itself).
-- A renamed column keeps its data, its attnum, its index entries and the checks that use it; the
-- checks named after a column are renamed to the names PostgreSQL gives them in docs/design/schema.sql,
-- and log_unit_change() is replaced because its body names the price column. schema.sql matches.
ALTER TABLE "units" RENAME COLUMN "price_aed" TO "price_syp";--> statement-breakpoint
ALTER TABLE "units" RENAME CONSTRAINT "units_price_aed_check" TO "units_price_syp_check";--> statement-breakpoint
ALTER TABLE "exchange_rates" RENAME COLUMN "aed_per_unit" TO "syp_per_unit";--> statement-breakpoint
ALTER TABLE "exchange_rates" RENAME CONSTRAINT "exchange_rates_aed_per_unit_check" TO "exchange_rates_syp_per_unit_check";--> statement-breakpoint
ALTER TABLE "catalog_versions" RENAME COLUMN "aed_per_unit_used" TO "syp_per_unit_used";--> statement-breakpoint
ALTER TABLE "projects" RENAME COLUMN "service_charge_aed_sqm" TO "service_charge_syp_sqm";--> statement-breakpoint

-- FR-DAT-09: every change of price or status adds exactly one history row
CREATE OR REPLACE FUNCTION log_unit_change() RETURNS trigger AS $$
BEGIN
  IF NEW.price_syp IS DISTINCT FROM OLD.price_syp THEN
    INSERT INTO unit_history (unit_id, field, old_value, new_value, changed_by)
    VALUES (NEW.id, 'price', OLD.price_syp::text, NEW.price_syp::text, current_setting('reih.user_id')::uuid);
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO unit_history (unit_id, field, old_value, new_value, changed_by)
    VALUES (NEW.id, 'status', OLD.status::text, NEW.status::text, current_setting('reih.user_id')::uuid);
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
