import { boolean, foreignKey, pgTable, uuid, varchar } from 'drizzle-orm/pg-core';
import { createdAt, primaryId, updatedAt } from '../../support/database/column-types.js';
import { amenityCategories } from './amenity-category.model.js';

export const amenities = pgTable(
  'amenities',
  {
    id: primaryId(),
    categoryId: uuid('category_id').notNull(),
    nameAr: varchar('name_ar', { length: 200 }).notNull(),
    nameEn: varchar('name_en', { length: 200 }).notNull(),
    icon: varchar('icon', { length: 50 }),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    foreignKey({
      name: 'amenities_category_id_fk',
      columns: [t.categoryId],
      foreignColumns: [amenityCategories.id],
    }),
  ],
);
