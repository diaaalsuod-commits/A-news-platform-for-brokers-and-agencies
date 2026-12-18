-- Phase S, step S3 (D-04, FR-DAT-03): areas are governorates and districts. Pure renames, written by
-- hand: the two values of area_level, the projects column and its foreign key. A renamed enum value
-- keeps its place and its rows, and the check areas_check follows it; a renamed column keeps its data
-- and its attnum. The default of areas.country_code stays until step S6. docs/design/schema.sql matches.
ALTER TYPE "area_level" RENAME VALUE 'emirate' TO 'governorate';--> statement-breakpoint
ALTER TYPE "area_level" RENAME VALUE 'community' TO 'district';--> statement-breakpoint
ALTER TABLE "projects" RENAME COLUMN "community_id" TO "district_id";--> statement-breakpoint
ALTER TABLE "projects" RENAME CONSTRAINT "projects_community_id_fk" TO "projects_district_id_fk";
