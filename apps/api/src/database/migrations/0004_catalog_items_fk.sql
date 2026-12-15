-- Q8 of P4.3, done in P7.1a: a broker's chosen payment plan may be deleted by the Data Operator, so the
-- catalog item keeps its place with no plan (SET NULL; the PDF falls back to the project's default plan),
-- and a unit named by a catalog item cannot be deleted (RESTRICT). docs/design/schema.sql matches.
ALTER TABLE "catalog_items" DROP CONSTRAINT "catalog_items_unit_id_fk";
--> statement-breakpoint
ALTER TABLE "catalog_items" DROP CONSTRAINT "catalog_items_payment_plan_id_fk";
--> statement-breakpoint
ALTER TABLE "catalog_items" ADD CONSTRAINT "catalog_items_unit_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_items" ADD CONSTRAINT "catalog_items_payment_plan_id_fk" FOREIGN KEY ("payment_plan_id") REFERENCES "public"."payment_plans"("id") ON DELETE set null ON UPDATE no action;