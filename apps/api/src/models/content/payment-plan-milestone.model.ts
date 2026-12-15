import { sql } from 'drizzle-orm';
import {
  check,
  date,
  foreignKey,
  numeric,
  pgTable,
  smallint,
  unique,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { createdAt, primaryId, updatedAt } from '../../support/database/column-types.js';
import { milestoneTimingEnum } from '../../support/database/enums.js';
import { paymentPlans } from './payment-plan.model.js';

export const paymentPlanMilestones = pgTable(
  'payment_plan_milestones',
  {
    id: primaryId(),
    planId: uuid('plan_id').notNull(),
    seq: smallint('seq').notNull(),
    labelEn: varchar('label_en', { length: 150 }).notNull(),
    labelAr: varchar('label_ar', { length: 150 }),
    percentage: numeric('percentage', { precision: 5, scale: 2 }).notNull(),
    timing: milestoneTimingEnum('timing').notNull(),
    dueDate: date('due_date'),
    constructionPct: smallint('construction_pct'),
    monthsAfterHandover: smallint('months_after_handover'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check('payment_plan_milestones_percentage_check', sql`percentage > 0 AND percentage <= 100`),
    unique('payment_plan_milestones_plan_id_seq_key').on(t.planId, t.seq),
    foreignKey({
      name: 'payment_plan_milestones_plan_id_fk',
      columns: [t.planId],
      foreignColumns: [paymentPlans.id],
    }).onDelete('cascade'),
  ],
);
