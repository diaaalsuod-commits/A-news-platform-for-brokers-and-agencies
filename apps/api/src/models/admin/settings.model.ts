import { foreignKey, pgTable, smallint, uuid, varchar } from 'drizzle-orm/pg-core';
import { createdAt, primaryId, updatedAt } from '../../support/database/column-types.js';
import { usersTarget } from '../../support/database/fk-targets.js';

/** Holds a single row. */
export const settings = pgTable(
  'settings',
  {
    id: primaryId(),
    staleThresholdDays: smallint('stale_threshold_days').notNull().default(14),
    invitationValidityDays: smallint('invitation_validity_days').notNull().default(7),
    dailyRevealLimit: smallint('daily_reveal_limit').notNull().default(30),
    currentTermsVersion: varchar('current_terms_version', { length: 20 }).notNull().default('1.0'),
    updatedBy: uuid('updated_by'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    foreignKey({
      name: 'settings_updated_by_fk',
      columns: [t.updatedBy],
      foreignColumns: [usersTarget.id],
    }),
  ],
);
