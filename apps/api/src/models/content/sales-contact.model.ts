import { sql } from 'drizzle-orm';
import { boolean, date, foreignKey, pgTable, text, uuid, varchar } from 'drizzle-orm/pg-core';
import { citext, createdAt, primaryId, updatedAt } from '../../support/database/column-types.js';
import { developers } from './developer.model.js';

export const salesContacts = pgTable(
  'sales_contacts',
  {
    id: primaryId(),
    developerId: uuid('developer_id').notNull(),
    fullName: varchar('full_name', { length: 150 }).notNull(),
    title: varchar('title', { length: 100 }),
    phone: varchar('phone', { length: 20 }).notNull(),
    whatsapp: varchar('whatsapp', { length: 20 }),
    email: citext('email'),
    languages: text('languages')
      .array()
      .notNull()
      .default(sql`'{}'`),
    verifiedAt: date('verified_at'),
    verificationSource: text('verification_source'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    foreignKey({
      name: 'sales_contacts_developer_id_fk',
      columns: [t.developerId],
      foreignColumns: [developers.id],
    }),
  ],
);
