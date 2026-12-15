import { sql } from 'drizzle-orm';
import { index, pgTable, text, varchar } from 'drizzle-orm/pg-core';
import { createdAt, primaryId, updatedAt } from '../../support/database/column-types.js';
import { recordStatusEnum } from '../../support/database/enums.js';

export const developers = pgTable(
  'developers',
  {
    id: primaryId(),
    nameAr: varchar('name_ar', { length: 200 }).notNull(),
    nameEn: varchar('name_en', { length: 200 }).notNull(),
    logoPath: text('logo_path'),
    descriptionAr: text('description_ar'),
    descriptionEn: text('description_en'),
    website: varchar('website', { length: 255 }),
    status: recordStatusEnum('status').notNull().default('active'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  () => [index('developers_name_trgm').using('gin', sql`(name_en || ' ' || name_ar) gin_trgm_ops`)],
);
