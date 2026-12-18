import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  numeric,
  pgTable,
  smallint,
  unique,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { createdAt, primaryId, updatedAt } from '../../support/database/column-types.js';
import { unitStatusEnum } from '../../support/database/enums.js';
import {
  furnishingTypesTarget,
  layoutsTarget,
  propertyTypesTarget,
  unitLevelsTarget,
} from '../../support/database/fk-targets.js';
import { projects } from './project.model.js';

export const units = pgTable(
  'units',
  {
    id: primaryId(),
    projectId: uuid('project_id').notNull(),
    unitNumber: varchar('unit_number', { length: 30 }).notNull(),
    propertyTypeId: uuid('property_type_id').notNull(),
    layoutId: uuid('layout_id').notNull(),
    unitLevelId: uuid('unit_level_id'),
    furnishingTypeId: uuid('furnishing_type_id'),
    bathrooms: smallint('bathrooms'),
    internalAreaSqm: numeric('internal_area_sqm', { precision: 10, scale: 2 }).notNull(),
    totalAreaSqm: numeric('total_area_sqm', { precision: 10, scale: 2 }),
    floorLabel: varchar('floor_label', { length: 10 }),
    floorSortKey: smallint('floor_sort_key'),
    view: varchar('view', { length: 100 }),
    priceSyp: numeric('price_syp', { precision: 14, scale: 2 }),
    status: unitStatusEnum('status').notNull().default('available'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('units_project_id_unit_number_key').on(t.projectId, t.unitNumber),
    check('units_price_syp_check', sql`price_syp IS NULL OR price_syp > 0`),
    check('units_internal_area_sqm_check', sql`internal_area_sqm > 0`),
    check('units_check', sql`status = 'on_request' OR price_syp IS NOT NULL`),
    foreignKey({
      name: 'units_project_id_fk',
      columns: [t.projectId],
      foreignColumns: [projects.id],
    }),
    foreignKey({
      name: 'units_property_type_id_fk',
      columns: [t.propertyTypeId],
      foreignColumns: [propertyTypesTarget.id],
    }),
    foreignKey({
      name: 'units_layout_id_fk',
      columns: [t.layoutId],
      foreignColumns: [layoutsTarget.id],
    }),
    foreignKey({
      name: 'units_unit_level_id_fk',
      columns: [t.unitLevelId],
      foreignColumns: [unitLevelsTarget.id],
    }),
    foreignKey({
      name: 'units_furnishing_type_id_fk',
      columns: [t.furnishingTypeId],
      foreignColumns: [furnishingTypesTarget.id],
    }),
    index('units_filter_idx').on(t.projectId, t.status, t.priceSyp, t.layoutId, t.propertyTypeId),
  ],
);
