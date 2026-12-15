import { boolean, smallint, varchar } from 'drizzle-orm/pg-core';
import { createdAt, primaryId, updatedAt } from '../../support/database/column-types.js';

/** Columns shared by the reference tables that have a code and no other fields. */
export const lookupColumns = (tableName: string) => ({
  id: primaryId(),
  code: varchar('code', { length: 30 }).notNull().unique(`${tableName}_code_key`),
  nameAr: varchar('name_ar', { length: 200 }).notNull(),
  nameEn: varchar('name_en', { length: 200 }).notNull(),
  sortOrder: smallint('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
