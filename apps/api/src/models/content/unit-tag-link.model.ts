import { foreignKey, pgTable, primaryKey, uuid } from 'drizzle-orm/pg-core';
import { unitTagsTarget } from '../../support/database/fk-targets.js';
import { units } from './unit.model.js';

export const unitTagLinks = pgTable(
  'unit_tag_links',
  {
    unitId: uuid('unit_id').notNull(),
    unitTagId: uuid('unit_tag_id').notNull(),
  },
  (t) => [
    primaryKey({ name: 'unit_tag_links_pkey', columns: [t.unitId, t.unitTagId] }),
    foreignKey({
      name: 'unit_tag_links_unit_id_fk',
      columns: [t.unitId],
      foreignColumns: [units.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'unit_tag_links_unit_tag_id_fk',
      columns: [t.unitTagId],
      foreignColumns: [unitTagsTarget.id],
      // FR-ADM-04: a unit tag in use cannot be deleted, only deactivated (migration 0003).
    }).onDelete('restrict'),
  ],
);
