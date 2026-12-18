import { sql } from 'drizzle-orm';
import {
  check,
  date,
  foreignKey,
  index,
  numeric,
  pgTable,
  smallint,
  text,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import {
  createdAt,
  geographyPoint,
  primaryId,
  timestamptz,
  updatedAt,
} from '../../support/database/column-types.js';
import {
  ownershipTypeEnum,
  projectStageEnum,
  publishStatusEnum,
} from '../../support/database/enums.js';
import { usersTarget } from '../../support/database/fk-targets.js';
import { areas } from './area.model.js';
import { developers } from './developer.model.js';

export const projects = pgTable(
  'projects',
  {
    id: primaryId(),
    developerId: uuid('developer_id').notNull(),
    communityId: uuid('community_id').notNull(),
    nameAr: varchar('name_ar', { length: 200 }).notNull(),
    nameEn: varchar('name_en', { length: 200 }).notNull(),
    descriptionAr: text('description_ar'),
    descriptionEn: text('description_en'),
    location: geographyPoint('location').notNull(),
    stage: projectStageEnum('stage').notNull(),
    expectedLaunchDate: date('expected_launch_date'),
    handoverQuarter: smallint('handover_quarter'),
    handoverYear: smallint('handover_year'),
    actualHandoverDate: date('actual_handover_date'),
    ownershipType: ownershipTypeEnum('ownership_type').notNull(),
    leaseTermYears: smallint('lease_term_years'),
    serviceChargeSypSqm: numeric('service_charge_syp_sqm', { precision: 10, scale: 2 }),
    status: publishStatusEnum('status').notNull().default('draft'),
    publishedAt: timestamptz('published_at'),
    lastVerifiedAt: timestamptz('last_verified_at'),
    lastVerificationSource: text('last_verification_source'),
    createdBy: uuid('created_by').notNull(),
    updatedBy: uuid('updated_by').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check('projects_handover_quarter_check', sql`handover_quarter BETWEEN 1 AND 4`),
    check('projects_check', sql`ownership_type = 'freehold' OR lease_term_years IS NOT NULL`),
    foreignKey({
      name: 'projects_developer_id_fk',
      columns: [t.developerId],
      foreignColumns: [developers.id],
    }),
    foreignKey({
      name: 'projects_community_id_fk',
      columns: [t.communityId],
      foreignColumns: [areas.id],
    }),
    foreignKey({
      name: 'projects_created_by_fk',
      columns: [t.createdBy],
      foreignColumns: [usersTarget.id],
    }),
    foreignKey({
      name: 'projects_updated_by_fk',
      columns: [t.updatedBy],
      foreignColumns: [usersTarget.id],
    }),
    index('projects_location_gix').using('gist', t.location),
    index('projects_published_idx')
      .on(t.status, t.stage)
      .where(sql`status = 'published'`),
    index('projects_name_trgm').using('gin', sql`(name_en || ' ' || name_ar) gin_trgm_ops`),
  ],
);
