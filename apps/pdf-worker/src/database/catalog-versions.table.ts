import { generationStatusValues } from '@reih/contracts';
import { jsonb, pgEnum, pgTable, smallint, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * The columns of catalog_versions that the worker reads and writes. The table belongs to the catalog
 * area of apps/api (models/catalog/catalog.model.ts), whose migrations create it; this is not a
 * second definition of it, only the worker's view, and no migration is generated from it.
 * test/versions.e2e.test.ts runs the API's migrations and checks every statement against them.
 */
const generationStatus = pgEnum('generation_status', generationStatusValues);

export const catalogVersions = pgTable('catalog_versions', {
  id: uuid('id').primaryKey(),
  status: generationStatus('status').notNull(),
  progress: smallint('progress').notNull(),
  attempts: smallint('attempts').notNull(),
  snapshot: jsonb('snapshot').notNull(),
  pdfPath: text('pdf_path'),
  errorMessage: text('error_message'),
  generatedAt: timestamp('generated_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
});
