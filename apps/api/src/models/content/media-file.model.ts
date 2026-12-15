import { bigint, foreignKey, pgTable, smallint, text, uuid, varchar } from 'drizzle-orm/pg-core';
import { createdAt, primaryId, updatedAt } from '../../support/database/column-types.js';
import { mediaTypeEnum } from '../../support/database/enums.js';
import { usersTarget } from '../../support/database/fk-targets.js';
import { projects } from './project.model.js';
import { units } from './unit.model.js';

export const mediaFiles = pgTable(
  'media_files',
  {
    id: primaryId(),
    projectId: uuid('project_id').notNull(),
    unitId: uuid('unit_id'),
    type: mediaTypeEnum('type').notNull(),
    title: varchar('title', { length: 200 }).notNull(),
    filePath: text('file_path').notNull(),
    mimeType: varchar('mime_type', { length: 80 }).notNull(),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
    displayOrder: smallint('display_order').notNull().default(0),
    sourceNote: text('source_note').notNull(),
    licenseNote: text('license_note').notNull(),
    uploadedBy: uuid('uploaded_by').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    foreignKey({
      name: 'media_files_project_id_fk',
      columns: [t.projectId],
      foreignColumns: [projects.id],
    }),
    foreignKey({
      name: 'media_files_unit_id_fk',
      columns: [t.unitId],
      foreignColumns: [units.id],
    }),
    foreignKey({
      name: 'media_files_uploaded_by_fk',
      columns: [t.uploadedBy],
      foreignColumns: [usersTarget.id],
    }),
  ],
);
