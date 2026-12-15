import { foreignKey, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { createdAt, primaryId, timestamptz } from '../../support/database/column-types.js';
import { usersTarget } from '../../support/database/fk-targets.js';
import { projects } from './project.model.js';

export const projectVerifications = pgTable(
  'project_verifications',
  {
    id: primaryId(),
    projectId: uuid('project_id').notNull(),
    verifiedAt: timestamptz('verified_at').notNull(),
    source: text('source').notNull(),
    notes: text('notes'),
    verifiedBy: uuid('verified_by').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      name: 'project_verifications_project_id_fk',
      columns: [t.projectId],
      foreignColumns: [projects.id],
    }),
    foreignKey({
      name: 'project_verifications_verified_by_fk',
      columns: [t.verifiedBy],
      foreignColumns: [usersTarget.id],
    }),
  ],
);
