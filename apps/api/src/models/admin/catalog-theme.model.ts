import { boolean, char, pgTable, varchar } from 'drizzle-orm/pg-core';
import { createdAt, primaryId, updatedAt } from '../../support/database/column-types.js';

export const catalogThemes = pgTable('catalog_themes', {
  id: primaryId(),
  name: varchar('name', { length: 80 }).notNull().unique('catalog_themes_name_key'),
  primaryColor: char('primary_color', { length: 7 }).notNull(),
  secondaryColor: char('secondary_color', { length: 7 }).notNull(),
  accentColor: char('accent_color', { length: 7 }).notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
