import { sql } from 'drizzle-orm';
import { check, foreignKey, index, numeric, pgTable, uuid } from 'drizzle-orm/pg-core';
import { createdAt, primaryId, timestamptz } from '../../support/database/column-types.js';
import { usersTarget } from '../../support/database/fk-targets.js';
import { currencies } from './currency.model.js';

export const exchangeRates = pgTable(
  'exchange_rates',
  {
    id: primaryId(),
    currencyId: uuid('currency_id').notNull(),
    aedPerUnit: numeric('aed_per_unit', { precision: 18, scale: 8 }).notNull(),
    effectiveAt: timestamptz('effective_at').notNull(),
    enteredBy: uuid('entered_by').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    check('exchange_rates_aed_per_unit_check', sql`aed_per_unit > 0`),
    foreignKey({
      name: 'exchange_rates_currency_id_fk',
      columns: [t.currencyId],
      foreignColumns: [currencies.id],
    }),
    foreignKey({
      name: 'exchange_rates_entered_by_fk',
      columns: [t.enteredBy],
      foreignColumns: [usersTarget.id],
    }),
    // NULLS FIRST is what a bare DESC means in schema.sql; drizzle-kit would write NULLS LAST.
    index('exchange_rates_latest_idx').on(t.currencyId, t.effectiveAt.desc().nullsFirst()),
  ],
);
