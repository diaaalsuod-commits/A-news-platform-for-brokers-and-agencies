import { boolean, char, pgTable, varchar } from 'drizzle-orm/pg-core';
import { createdAt, primaryId, updatedAt } from '../../support/database/column-types.js';

export const currencies = pgTable('currencies', {
  id: primaryId(),
  code: char('code', { length: 3 }).notNull().unique('currencies_code_key'),
  symbol: varchar('symbol', { length: 5 }).notNull(),
  nameAr: varchar('name_ar', { length: 200 }).notNull(),
  nameEn: varchar('name_en', { length: 200 }).notNull(),
  isEnabled: boolean('is_enabled').notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
