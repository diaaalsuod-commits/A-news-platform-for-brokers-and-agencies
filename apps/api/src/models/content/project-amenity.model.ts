import { foreignKey, pgTable, primaryKey, uuid } from 'drizzle-orm/pg-core';
import { amenitiesTarget } from '../../support/database/fk-targets.js';
import { projects } from './project.model.js';

export const projectAmenities = pgTable(
  'project_amenities',
  {
    projectId: uuid('project_id').notNull(),
    amenityId: uuid('amenity_id').notNull(),
  },
  (t) => [
    primaryKey({ name: 'project_amenities_pkey', columns: [t.projectId, t.amenityId] }),
    foreignKey({
      name: 'project_amenities_project_id_fk',
      columns: [t.projectId],
      foreignColumns: [projects.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'project_amenities_amenity_id_fk',
      columns: [t.amenityId],
      foreignColumns: [amenitiesTarget.id],
      // FR-ADM-04: an amenity in use cannot be deleted, only deactivated (migration 0003).
    }).onDelete('restrict'),
  ],
);
