import { MARKET } from '@reih/contracts';
import { sql } from 'drizzle-orm';
import {
  boolean,
  char,
  check,
  foreignKey,
  index,
  pgTable,
  text,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import {
  createdAt,
  geographyMultiPolygon,
  geographyPoint,
  primaryId,
  updatedAt,
} from '../../support/database/column-types.js';
import { areaLevelEnum } from '../../support/database/enums.js';

export const areas = pgTable(
  'areas',
  {
    id: primaryId(),
    parentId: uuid('parent_id'),
    level: areaLevelEnum('level').notNull(),
    countryCode: char('country_code', { length: 2 }).notNull().default(MARKET.countryCode),
    nameAr: varchar('name_ar', { length: 200 }).notNull(),
    nameEn: varchar('name_en', { length: 200 }).notNull(),
    descriptionAr: text('description_ar'),
    descriptionEn: text('description_en'),
    center: geographyPoint('center').notNull(),
    boundary: geographyMultiPolygon('boundary'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check('areas_check', sql`(level = 'community') = (parent_id IS NOT NULL)`),
    foreignKey({
      name: 'areas_parent_id_fk',
      columns: [t.parentId],
      foreignColumns: [t.id],
    }),
    index('areas_name_trgm').using('gin', sql`(name_en || ' ' || name_ar) gin_trgm_ops`),
    index('areas_boundary_gix').using('gist', t.boundary),
  ],
);
