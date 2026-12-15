import { sql } from 'drizzle-orm';
import { boolean, foreignKey, pgTable, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';
import { createdAt, primaryId, updatedAt } from '../../support/database/column-types.js';
import { projects } from './project.model.js';

export const paymentPlans = pgTable(
  'payment_plans',
  {
    id: primaryId(),
    projectId: uuid('project_id').notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    foreignKey({
      name: 'payment_plans_project_id_fk',
      columns: [t.projectId],
      foreignColumns: [projects.id],
    }),
    uniqueIndex('payment_plans_one_default')
      .on(t.projectId)
      .where(sql`is_default`),
  ],
);
