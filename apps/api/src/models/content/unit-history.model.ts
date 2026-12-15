import { foreignKey, index, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { primaryId, timestamptz } from '../../support/database/column-types.js';
import { historyFieldEnum } from '../../support/database/enums.js';
import { usersTarget } from '../../support/database/fk-targets.js';
import { units } from './unit.model.js';

/** Append-only (BR-16). The log_unit_change trigger writes it; nothing else should. */
export const unitHistory = pgTable(
  'unit_history',
  {
    id: primaryId(),
    unitId: uuid('unit_id').notNull(),
    field: historyFieldEnum('field').notNull(),
    oldValue: text('old_value'),
    newValue: text('new_value').notNull(),
    changedBy: uuid('changed_by').notNull(),
    changedAt: timestamptz('changed_at').notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'unit_history_unit_id_fk',
      columns: [t.unitId],
      foreignColumns: [units.id],
    }),
    foreignKey({
      name: 'unit_history_changed_by_fk',
      columns: [t.changedBy],
      foreignColumns: [usersTarget.id],
    }),
    // NULLS FIRST is what a bare DESC means in schema.sql; drizzle-kit would write NULLS LAST.
    index('unit_history_unit_idx').on(t.unitId, t.changedAt.desc().nullsFirst()),
  ],
);
