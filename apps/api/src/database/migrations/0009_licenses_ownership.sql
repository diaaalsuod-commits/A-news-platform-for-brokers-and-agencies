-- Phase S, step S5 (D-04; FR-ACC-05, FR-AGY-01, FR-ADM-01, FR-DAT-04), written by hand. The license
-- columns take the names of the Syrian market (renames: values and the unique key are kept), the lease
-- term goes with its check, and ownership_type has the four Syrian values. The type is replaced, not
-- extended: a new type keeps the values in the order of docs/design/schema.sql and can be used in the
-- same transaction. There is no production data; a development row keeps a valid value until the
-- reseed of step S7: freehold becomes green_title_deed and leasehold becomes temporary_register.
ALTER TABLE "agencies" RENAME COLUMN "trade_license_no" TO "commercial_registration_no";--> statement-breakpoint
ALTER TABLE "agencies" RENAME CONSTRAINT "agencies_trade_license_no_key" TO "agencies_commercial_registration_no_key";--> statement-breakpoint
ALTER TABLE "agency_branding" RENAME COLUMN "orn" TO "office_license_no";--> statement-breakpoint
ALTER TABLE "users" RENAME COLUMN "brn" TO "broker_license_no";--> statement-breakpoint
ALTER TABLE "projects" DROP CONSTRAINT "projects_check";--> statement-breakpoint
ALTER TABLE "projects" DROP COLUMN "lease_term_years";--> statement-breakpoint
ALTER TYPE "ownership_type" RENAME TO "ownership_type_old";--> statement-breakpoint
CREATE TYPE "ownership_type" AS ENUM('green_title_deed', 'court_ruling', 'regulatory_shares', 'temporary_register');--> statement-breakpoint
ALTER TABLE "projects" ALTER COLUMN "ownership_type" TYPE "ownership_type" USING (
  CASE "ownership_type"::text WHEN 'freehold' THEN 'green_title_deed' ELSE 'temporary_register' END
)::"ownership_type";--> statement-breakpoint
DROP TYPE "ownership_type_old";
