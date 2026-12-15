import { boolean, pgTable, smallint, varchar } from 'drizzle-orm/pg-core';
import { createdAt, primaryId, updatedAt } from '../../support/database/column-types.js';

export const layouts = pgTable('layouts', {
  id: primaryId(),
  code: varchar('code', { length: 30 }).notNull().unique('layouts_code_key'),
  bedrooms: smallint('bedrooms').notNull(),
  nameAr: varchar('name_ar', { length: 200 }).notNull(),
  nameEn: varchar('name_en', { length: 200 }).notNull(),
  sortOrder: smallint('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
