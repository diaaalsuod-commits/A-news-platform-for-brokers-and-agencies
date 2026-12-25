import { Inject, Injectable } from '@nestjs/common';
import type {
  ExpectedHandover,
  MediaType,
  MilestoneTiming,
  OwnershipType,
  ProjectStage,
  UnitStatus,
} from '@reih/contracts';
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { containsPattern, DATABASE, type DatabaseReader } from '../../support/database/index.js';
import { areas } from '../../models/content/area.model.js';
import { developers } from '../../models/content/developer.model.js';
import { mediaFiles } from '../../models/content/media-file.model.js';
import { paymentPlanMilestones } from '../../models/content/payment-plan-milestone.model.js';
import { paymentPlans } from '../../models/content/payment-plan.model.js';
import { projectAmenities } from '../../models/content/project-amenity.model.js';
import { projects } from '../../models/content/project.model.js';
import { unitTagLinks } from '../../models/content/unit-tag-link.model.js';
import { units } from '../../models/content/unit.model.js';
import { licensedMedia } from './project.repository.js';

/** A published project as the broker-facing modules read it. It carries no contact details. */
export interface PublishedProject {
  id: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string | null;
  descriptionEn: string | null;
  /** logoKey is for a signed link (FR-PRJ-07). */
  developer: { id: string; nameAr: string; nameEn: string; logoKey: string | null };
  district: { id: string; nameAr: string; nameEn: string };
  location: { lng: number; lat: number };
  stage: ProjectStage;
  expectedLaunchDate: string | null;
  expectedHandover: ExpectedHandover | null;
  actualHandoverDate: string | null;
  ownershipType: OwnershipType;
  /** SYP per m², a decimal string (BR-03). */
  serviceChargeSypPerSqm: string | null;
  amenityIds: string[];
  publishedAt: Date;
  lastVerifiedAt: Date;
  lastVerificationSource: string;
}

/** A licensed media file of a published project (BR-14). fileKey is for a signed link later. */
export interface PublishedMedia {
  id: string;
  type: MediaType;
  title: string;
  displayOrder: number;
  mimeType: string;
  sizeBytes: number;
  fileKey: string;
  /** The unit a floor plan is linked to (FR-DAT-08). */
  unitId: string | null;
}

/** A unit's price and internal area, as stored: what a price per area is computed from. */
export interface PriceAndArea {
  priceSyp: string;
  internalAreaSqm: string;
}

/** FR-PRJ-02, FR-UNT-01: a published project's units in numbers. */
export interface PublishedUnitSummary {
  total: number;
  available: number;
  /** Of all its units. */
  propertyTypeIds: string[];
  /** Of its available units; null when there is none. */
  price: { min: string; max: string } | null;
  /** The available units with the lowest and the highest price per m²; null when there is none. */
  perSqm: { min: PriceAndArea; max: PriceAndArea } | null;
  /** Every layout that has a unit, in no given order. */
  layouts: {
    layoutId: string;
    total: number;
    available: number;
    lowestPriceSyp: string | null;
  }[];
}

/** A unit of a published project. */
export interface PublishedUnit {
  id: string;
  unitNumber: string;
  propertyTypeId: string;
  layoutId: string;
  unitLevelId: string | null;
  furnishingTypeId: string | null;
  bathrooms: number | null;
  internalAreaSqm: string;
  totalAreaSqm: string | null;
  floorLabel: string | null;
  view: string | null;
  /** Null for a unit on request, even when the Data Operator recorded a price. */
  priceSyp: string | null;
  status: UnitStatus;
  tagIds: string[];
}

export interface PublishedUnitsQuery {
  projectId: string;
  status?: UnitStatus | undefined;
  layoutId?: string | undefined;
  sort: 'floor' | 'price' | 'size' | 'layout';
  order: 'asc' | 'desc';
  /** The layout ids in the order sort=layout follows: their names and order are admin's. */
  layoutOrder: readonly string[];
  page: number;
  pageSize: number;
}

/** FR-PRJ-05: a payment plan with its milestones in order. */
export interface PublishedPaymentPlan {
  id: string;
  name: string;
  isDefault: boolean;
  milestones: {
    seq: number;
    labelAr: string | null;
    labelEn: string;
    percentage: string;
    timing: MilestoneTiming;
    dueDate: string | null;
    constructionPct: number | null;
    monthsAfterHandover: number | null;
  }[];
}

/**
 * What the map and its filters ask for (FR-MAP-04, FR-FLT-02 to FR-FLT-07). Groups combine with
 * AND; an empty list or a null group does not filter. Amounts are already in SYP and m² (BR-03,
 * BR-04), as exact decimal strings.
 */
export interface PublishedProjectFilter extends PublishedFilter {
  /** WGS 84, west-south-east-north; compared as the flat lng/lat rectangle the map shows. */
  bbox: { minLng: number; minLat: number; maxLng: number; maxLat: number };
}

/** The filter groups without a place on the map: what the map and the assistant share. */
export interface PublishedFilter {
  /** FR-FLT-02: a project matches its district, or any district of a listed governorate. */
  governorateIds: readonly string[];
  districtIds: readonly string[];
  developerIds: readonly string[];
  stages: readonly ProjectStage[];
  /**
   * FR-FLT-05: the expected handover as year × 4 + quarter − 1, bounds included, OR-ed with
   * "ready" (stage = ready). actual_handover_date is never read (BR-05).
   */
  handover: { from: number | null; to: number | null; ready: boolean } | null;
  /** BR-09: one available unit must match every field given here; null = no unit filter. */
  unit: {
    priceMinSyp: string | null;
    priceMaxSyp: string | null;
    propertyTypeIds: readonly string[];
    layoutIds: readonly string[];
    sizeMinSqm: string | null;
    sizeMaxSqm: string | null;
  } | null;
}

/** FR-AIA-01: the available units the assistant asks for. */
export interface AvailableUnitsFilter extends PublishedFilter {
  /** Only this project, or null for all. */
  projectId: string | null;
}

export type AvailableUnitsSort = 'cheapest' | 'dearest' | 'smallest' | 'largest' | 'newest';

/** FR-AIA-04: what a district has for the filters of a question. */
export interface DistrictFigures {
  district: { id: string; nameAr: string; nameEn: string };
  governorateId: string;
  /** Published projects that match. */
  projects: number;
  /** Their available units that match. */
  units: number;
  minPriceSyp: string | null;
  maxPriceSyp: string | null;
}

export interface ProjectFigures {
  id: string;
  nameAr: string;
  nameEn: string;
  district: { nameAr: string; nameEn: string };
  units: number;
  minPriceSyp: string | null;
}

export interface DeveloperFigures {
  id: string;
  nameAr: string;
  nameEn: string;
  projects: number;
}

/** An available unit with what a list across projects has to say about its project. */
export interface AvailableUnit {
  id: string;
  unitNumber: string;
  propertyTypeId: string;
  layoutId: string;
  internalAreaSqm: string;
  priceSyp: string;
  project: { id: string; nameAr: string; nameEn: string; stage: ProjectStage };
  district: { id: string; nameAr: string; nameEn: string };
  lastVerifiedAt: Date;
}

export type NameKind = 'place' | 'project' | 'developer';

/** FR-AIA-05: a stored name that may be the one a broker wrote, compared without spelling differences. */
export interface NameCandidate {
  id: string;
  nameAr: string;
  nameEn: string;
  /** The same letters, in Arabic or in English. */
  exact: boolean;
  /** pg_trgm, 0 to 1, of the normalised letters. */
  similarity: number;
  /** For a place only. */
  place: { level: 'governorate' | 'district'; governorateId: string; center: Point } | null;
}

/** FR-AIA-03: a district near another one. */
export interface NearbyDistrict {
  id: string;
  governorateId: string;
  nameAr: string;
  nameEn: string;
}

/** A published project as a map marker (FR-MAP-02). */
export interface PublishedProjectMarker {
  id: string;
  nameAr: string;
  nameEn: string;
  stage: ProjectStage;
  lng: number;
  lat: number;
  /** The lowest SYP price of an available unit matching the unit filters, or null (BR-09). */
  minPriceSyp: string | null;
}

interface Bilingual {
  nameAr: string;
  nameEn: string;
}

interface Point {
  lng: number;
  lat: number;
}

/** FR-FLT-01: suggestions, at most `limit` of each kind. */
export interface PublishedSuggestions {
  projects: (Bilingual & {
    id: string;
    stage: ProjectStage;
    developer: Bilingual;
    district: Bilingual;
    location: Point;
  })[];
  districts: (Bilingual & { id: string; governorate: Bilingual; center: Point })[];
  developers: (Bilingual & { id: string })[];
}

/** FR-FLT-02: a governorate with its districts, as the location filter offers them. */
export interface FilterGovernorate extends Bilingual {
  id: string;
  center: Point;
  districts: (Bilingual & { id: string; center: Point })[];
}

const district = alias(areas, 'district');
const governorate = alias(areas, 'governorate');
const published = eq(projects.status, 'published');
const lng = (column: SQL | typeof projects.location) =>
  sql<number>`ST_X(${column}::geometry)`.mapWith(Number);
const lat = (column: SQL | typeof projects.location) =>
  sql<number>`ST_Y(${column}::geometry)`.mapWith(Number);

/**
 * Answer 1 of the Phase 5 plan: an area is offered in the filters and in search while it is active
 * or still has a published project; a governorate counts the projects of all its districts.
 */
const offeredDistrict = sql`(${district.isActive} OR EXISTS (
  SELECT 1 FROM projects pp WHERE pp.district_id = ${district.id} AND pp.status = 'published'))`;
const offeredGovernorate = sql`(${governorate.isActive} OR EXISTS (
  SELECT 1 FROM projects pp JOIN areas cc ON cc.id = pp.district_id
  WHERE cc.parent_id = ${governorate.id} AND pp.status = 'published'))`;
const developerHasPublished = sql`EXISTS (
  SELECT 1 FROM projects pp WHERE pp.developer_id = ${developers.id} AND pp.status = 'published')`;

/**
 * BR-09: the conditions one unit of the outer project must meet. Only available units count, so an
 * on_request unit never gives a price, even with one stored. Amounts are compared as numeric, exactly.
 */
function unitConditions(unit: PublishedProjectFilter['unit']): SQL[] {
  const conditions: SQL[] = [
    sql`${units.projectId} = ${projects.id}`,
    sql`${units.status} = 'available'`,
  ];
  if (!unit) return conditions;
  if (unit.priceMinSyp !== null)
    conditions.push(sql`${units.priceSyp} >= ${unit.priceMinSyp}::numeric`);
  if (unit.priceMaxSyp !== null)
    conditions.push(sql`${units.priceSyp} <= ${unit.priceMaxSyp}::numeric`);
  if (unit.propertyTypeIds.length) {
    conditions.push(inArray(units.propertyTypeId, [...unit.propertyTypeIds]));
  }
  if (unit.layoutIds.length) conditions.push(inArray(units.layoutId, [...unit.layoutIds]));
  if (unit.sizeMinSqm !== null) {
    conditions.push(sql`${units.internalAreaSqm} >= ${unit.sizeMinSqm}::numeric`);
  }
  if (unit.sizeMaxSqm !== null) {
    conditions.push(sql`${units.internalAreaSqm} <= ${unit.sizeMaxSqm}::numeric`);
  }
  return conditions;
}

/**
 * An on_request unit has no price for a broker, whatever is recorded for it (decision of
 * 2026-11-14): not in an answer, and not as its place in the price sort.
 */
const shownPrice = sql<string | null>`CASE WHEN ${units.status} = 'on_request' THEN NULL
  ELSE ${units.priceSyp} END`;

const unitColumns = {
  id: units.id,
  unitNumber: units.unitNumber,
  propertyTypeId: units.propertyTypeId,
  layoutId: units.layoutId,
  unitLevelId: units.unitLevelId,
  furnishingTypeId: units.furnishingTypeId,
  bathrooms: units.bathrooms,
  internalAreaSqm: units.internalAreaSqm,
  totalAreaSqm: units.totalAreaSqm,
  floorLabel: units.floorLabel,
  view: units.view,
  priceSyp: shownPrice,
  status: units.status,
  tagIds: sql<string[]>`coalesce((
    SELECT array_agg(l.unit_tag_id::text ORDER BY l.unit_tag_id)
    FROM ${unitTagLinks} l WHERE l.unit_id = ${units.id}), '{}'::text[])`,
};

/** FR-UNT-03: what a units list is sorted by. */
function sortValue({ sort, layoutOrder }: PublishedUnitsQuery): SQL {
  switch (sort) {
    case 'floor':
      return sql`${units.floorSortKey}`;
    case 'price':
      return shownPrice;
    case 'size':
      return sql`${units.internalAreaSqm}`;
    case 'layout':
      return sql`array_position(${sql.param([...layoutOrder])}::uuid[], ${units.layoutId})`;
  }
}

/** What the filter groups ask of a project itself, published first of all (BR-08); needs the district join. */
function projectConditions(filter: PublishedFilter): SQL[] {
  const conditions: SQL[] = [published];

  const location: SQL[] = [];
  if (filter.districtIds.length) {
    location.push(inArray(projects.districtId, [...filter.districtIds]));
  }
  if (filter.governorateIds.length)
    location.push(inArray(district.parentId, [...filter.governorateIds]));
  if (location.length) conditions.push(or(...location) as SQL);

  if (filter.developerIds.length) {
    conditions.push(inArray(projects.developerId, [...filter.developerIds]));
  }
  if (filter.stages.length) conditions.push(inArray(projects.stage, [...filter.stages]));

  const { handover } = filter;
  if (handover) {
    const either: SQL[] = [];
    if (handover.from !== null || handover.to !== null) {
      const ordinal = sql`(${projects.handoverYear} * 4 + ${projects.handoverQuarter} - 1)`;
      const range: SQL[] = [isNotNull(projects.handoverYear), isNotNull(projects.handoverQuarter)];
      if (handover.from !== null) range.push(sql`${ordinal} >= ${handover.from}::int`);
      if (handover.to !== null) range.push(sql`${ordinal} <= ${handover.to}::int`);
      either.push(and(...range) as SQL);
    }
    if (handover.ready) either.push(eq(projects.stage, 'ready'));
    if (either.length) conditions.push(or(...either) as SQL);
  }
  return conditions;
}

/** Everything a project must meet to be on the map (FR-MAP-04, BR-08); needs the district join. */
function markerConditions(filter: PublishedProjectFilter): SQL[] {
  const { bbox } = filter;
  const conditions: SQL[] = [
    ...projectConditions(filter),
    sql`ST_Intersects(${projects.location}::geometry, ST_MakeEnvelope(${bbox.minLng}::float8,
      ${bbox.minLat}::float8, ${bbox.maxLng}::float8, ${bbox.maxLat}::float8, 4326))`,
  ];
  if (filter.unit) {
    conditions.push(
      sql`EXISTS (SELECT 1 FROM ${units} WHERE ${and(...unitConditions(filter.unit))})`,
    );
  }
  return conditions;
}

/**
 * A name without the spelling differences of Arabic and of its Latin forms: ة/ه, أ إ آ/ا, ى/ي, marks, spaces,
 * hyphens, case and the article. The one rule for stored names and for what a broker writes: both go
 * through this SQL.
 */
const plainName = (text: SQL | typeof projects.nameAr): SQL => sql`regexp_replace(
  regexp_replace(
    translate(lower(${text}), 'أإآٱةىؤئ', 'ااااهيوي'),
    '^\\s*(ال|al[ -]|el[ -])', ''),
  '[^[:alnum:]]|[ً-ْـ]', '', 'g')`;

const UNIT_ORDER: Record<AvailableUnitsSort, SQL[]> = {
  cheapest: [sql`${units.priceSyp} ASC`],
  dearest: [sql`${units.priceSyp} DESC`],
  smallest: [sql`${units.internalAreaSqm} ASC`, sql`${units.priceSyp} ASC`],
  largest: [sql`${units.internalAreaSqm} DESC`, sql`${units.priceSyp} ASC`],
  // C14 of docs/plans/ai-assistant.md: the newest is the project published last.
  newest: [sql`${projects.publishedAt} DESC NULLS LAST`, sql`${units.priceSyp} ASC`],
};

/**
 * The SQL behind ProjectReadModel. Every query filters on status = 'published' (BR-08) and media
 * on a recorded source and license (BR-14). No query selects a sales contact.
 */
@Injectable()
export class ProjectReadRepository {
  constructor(@Inject(DATABASE) private readonly db: NodePgDatabase) {}

  async findPublished(
    projectId: string,
    reader: DatabaseReader = this.db,
  ): Promise<PublishedProject | null> {
    const [row] = await reader
      .select({
        id: projects.id,
        nameAr: projects.nameAr,
        nameEn: projects.nameEn,
        descriptionAr: projects.descriptionAr,
        descriptionEn: projects.descriptionEn,
        developerId: developers.id,
        developerNameAr: developers.nameAr,
        developerNameEn: developers.nameEn,
        developerLogoKey: developers.logoPath,
        districtId: district.id,
        districtNameAr: district.nameAr,
        districtNameEn: district.nameEn,
        lng: sql<number>`ST_X(${projects.location}::geometry)`.mapWith(Number),
        lat: sql<number>`ST_Y(${projects.location}::geometry)`.mapWith(Number),
        stage: projects.stage,
        expectedLaunchDate: projects.expectedLaunchDate,
        handoverQuarter: projects.handoverQuarter,
        handoverYear: projects.handoverYear,
        actualHandoverDate: projects.actualHandoverDate,
        ownershipType: projects.ownershipType,
        serviceChargeSypSqm: projects.serviceChargeSypSqm,
        publishedAt: projects.publishedAt,
        lastVerifiedAt: projects.lastVerifiedAt,
        lastVerificationSource: projects.lastVerificationSource,
      })
      .from(projects)
      .innerJoin(developers, eq(developers.id, projects.developerId))
      .innerJoin(district, eq(district.id, projects.districtId))
      .where(and(eq(projects.id, projectId), published));
    if (!row) return null;

    const amenityRows = await reader
      .select({ amenityId: projectAmenities.amenityId })
      .from(projectAmenities)
      .where(eq(projectAmenities.projectId, projectId))
      .orderBy(asc(projectAmenities.amenityId));

    return {
      id: row.id,
      nameAr: row.nameAr,
      nameEn: row.nameEn,
      descriptionAr: row.descriptionAr,
      descriptionEn: row.descriptionEn,
      developer: {
        id: row.developerId,
        nameAr: row.developerNameAr,
        nameEn: row.developerNameEn,
        logoKey: row.developerLogoKey,
      },
      district: { id: row.districtId, nameAr: row.districtNameAr, nameEn: row.districtNameEn },
      location: { lng: row.lng, lat: row.lat },
      stage: row.stage,
      expectedLaunchDate: row.expectedLaunchDate,
      expectedHandover:
        row.handoverQuarter !== null && row.handoverYear !== null
          ? { quarter: row.handoverQuarter, year: row.handoverYear }
          : null,
      actualHandoverDate: row.actualHandoverDate,
      ownershipType: row.ownershipType,
      serviceChargeSypPerSqm: row.serviceChargeSypSqm,
      amenityIds: amenityRows.map((amenity) => amenity.amenityId),
      // A published project always has both (FR-DAT-05); the database does not say so.
      publishedAt: row.publishedAt as Date,
      lastVerifiedAt: row.lastVerifiedAt as Date,
      lastVerificationSource: row.lastVerificationSource as string,
    };
  }

  async listPublishedMedia(
    projectId: string,
    reader: DatabaseReader = this.db,
  ): Promise<PublishedMedia[]> {
    return reader
      .select({
        id: mediaFiles.id,
        type: mediaFiles.type,
        title: mediaFiles.title,
        displayOrder: mediaFiles.displayOrder,
        mimeType: mediaFiles.mimeType,
        sizeBytes: mediaFiles.sizeBytes,
        fileKey: mediaFiles.filePath,
        unitId: mediaFiles.unitId,
      })
      .from(mediaFiles)
      .innerJoin(projects, eq(projects.id, mediaFiles.projectId))
      .where(and(eq(mediaFiles.projectId, projectId), published, licensedMedia))
      .orderBy(asc(mediaFiles.displayOrder), asc(mediaFiles.createdAt), asc(mediaFiles.id));
  }

  /**
   * FR-PRJ-02, FR-UNT-01: the counts and price ranges of a published project's units, in one
   * statement whatever their number. Prices are of available units only. Each end of the price per
   * area range is one unit's price and area, so it can be computed exactly and equals what that
   * unit's card shows.
   */
  async unitSummary(
    projectId: string,
    reader: DatabaseReader = this.db,
  ): Promise<PublishedUnitSummary> {
    const available = sql`FILTER (WHERE ${units.status} = 'available')`;
    const perSqmEnd = (direction: SQL) => sql<PriceAndArea | null>`(array_agg(
      json_build_object('priceSyp', ${units.priceSyp}::text,
        'internalAreaSqm', ${units.internalAreaSqm}::text)
      ORDER BY ${units.priceSyp} / ${units.internalAreaSqm} ${direction}, ${units.id})
      ${available})[1]`;
    const rows = await reader
      .select({
        layoutId: sql<string | null>`${units.layoutId}`,
        total: count(),
        available: sql<number>`count(*) ${available}`.mapWith(Number),
        minPrice: sql<string | null>`min(${units.priceSyp}) ${available}`,
        maxPrice: sql<string | null>`max(${units.priceSyp}) ${available}`,
        minPerSqm: perSqmEnd(sql`ASC`),
        maxPerSqm: perSqmEnd(sql`DESC`),
        propertyTypeIds: sql<string[] | null>`array_agg(DISTINCT ${units.propertyTypeId}::text)`,
      })
      .from(units)
      .innerJoin(projects, eq(projects.id, units.projectId))
      .where(and(eq(units.projectId, projectId), published))
      .groupBy(sql`GROUPING SETS ((), (${units.layoutId}))`);

    // layout_id is NOT NULL, so the row without one is the whole project.
    const all = rows.find((row) => row.layoutId === null);
    return {
      total: all?.total ?? 0,
      available: all?.available ?? 0,
      propertyTypeIds: all?.propertyTypeIds ?? [],
      price: all?.minPrice && all.maxPrice ? { min: all.minPrice, max: all.maxPrice } : null,
      perSqm: all?.minPerSqm && all.maxPerSqm ? { min: all.minPerSqm, max: all.maxPerSqm } : null,
      layouts: rows.flatMap(({ layoutId, total, available: free, minPrice }) =>
        layoutId === null ? [] : [{ layoutId, total, available: free, lowestPriceSyp: minPrice }],
      ),
    };
  }

  /** FR-UNT-03: one page of a published project's units and their number. Two statements. */
  async listPublishedUnits(
    query: PublishedUnitsQuery,
    reader: DatabaseReader = this.db,
  ): Promise<{ items: PublishedUnit[]; total: number }> {
    const where = and(
      eq(units.projectId, query.projectId),
      published,
      query.status ? eq(units.status, query.status) : undefined,
      query.layoutId ? eq(units.layoutId, query.layoutId) : undefined,
    );
    const direction = query.order === 'desc' ? sql`DESC` : sql`ASC`;
    const items = await reader
      .select(unitColumns)
      .from(units)
      .innerJoin(projects, eq(projects.id, units.projectId))
      .where(where)
      .orderBy(
        sql`${sortValue(query)} ${direction} NULLS LAST`,
        asc(units.unitNumber),
        asc(units.id),
      )
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize);
    const [totals] = await reader
      .select({ total: count() })
      .from(units)
      .innerJoin(projects, eq(projects.id, units.projectId))
      .where(where);
    return { items, total: totals?.total ?? 0 };
  }

  /** FR-UNT-02: one unit of this published project, or null; another project's is not found. */
  async findPublishedUnit(
    projectId: string,
    unitId: string,
    reader: DatabaseReader = this.db,
  ): Promise<PublishedUnit | null> {
    const [row] = await reader
      .select(unitColumns)
      .from(units)
      .innerJoin(projects, eq(projects.id, units.projectId))
      .where(and(eq(units.id, unitId), eq(units.projectId, projectId), published));
    return row ?? null;
  }

  /** FR-PRJ-05: the plans of a published project, the default first, then by creation. */
  async listPublishedPlans(
    projectId: string,
    reader: DatabaseReader = this.db,
  ): Promise<PublishedPaymentPlan[]> {
    const rows = await reader
      .select({
        id: paymentPlans.id,
        name: paymentPlans.name,
        isDefault: paymentPlans.isDefault,
        seq: paymentPlanMilestones.seq,
        labelAr: paymentPlanMilestones.labelAr,
        labelEn: paymentPlanMilestones.labelEn,
        percentage: paymentPlanMilestones.percentage,
        timing: paymentPlanMilestones.timing,
        dueDate: paymentPlanMilestones.dueDate,
        constructionPct: paymentPlanMilestones.constructionPct,
        monthsAfterHandover: paymentPlanMilestones.monthsAfterHandover,
      })
      .from(paymentPlans)
      .innerJoin(projects, eq(projects.id, paymentPlans.projectId))
      .innerJoin(paymentPlanMilestones, eq(paymentPlanMilestones.planId, paymentPlans.id))
      .where(and(eq(paymentPlans.projectId, projectId), published))
      .orderBy(
        desc(paymentPlans.isDefault),
        asc(paymentPlans.createdAt),
        asc(paymentPlans.id),
        asc(paymentPlanMilestones.seq),
      );

    const plans = new Map<string, PublishedPaymentPlan>();
    for (const { id, name, isDefault, ...milestone } of rows) {
      const plan = plans.get(id) ?? { id, name, isDefault, milestones: [] };
      plan.milestones.push(milestone);
      plans.set(id, plan);
    }
    return [...plans.values()];
  }

  /** FR-MAP-04: the matching published projects inside the box (BR-08, BR-09). */
  async findInBounds(filter: PublishedProjectFilter): Promise<PublishedProjectMarker[]> {
    return this.db
      .select({
        id: projects.id,
        nameAr: projects.nameAr,
        nameEn: projects.nameEn,
        stage: projects.stage,
        lng: lng(projects.location),
        lat: lat(projects.location),
        minPriceSyp: sql<string | null>`(SELECT min(${units.priceSyp}) FROM ${units}
          WHERE ${and(...unitConditions(filter.unit))})`,
      })
      .from(projects)
      .innerJoin(district, eq(district.id, projects.districtId))
      .where(and(...markerConditions(filter)))
      .orderBy(asc(projects.id));
  }

  /** FR-FLT-09: how many projects findInBounds would return. */
  async countInBounds(filter: PublishedProjectFilter): Promise<number> {
    const [row] = await this.db
      .select({ total: count() })
      .from(projects)
      .innerJoin(district, eq(district.id, projects.districtId))
      .where(and(...markerConditions(filter)));
    return row?.total ?? 0;
  }

  /**
   * FR-FLT-01: partial, case-insensitive matches in Arabic and English (LIKE wildcards in q are
   * taken literally), names that start with q first, then by trigram similarity. Published projects
   * only (BR-08), developers with a published project, offered districts (answer 1).
   */
  async suggest(q: string, limit: number): Promise<PublishedSuggestions> {
    const contains = containsPattern(q);
    const prefix = contains.slice(1);
    const rank = (nameEn: SQL | typeof projects.nameEn, nameAr: SQL | typeof projects.nameAr) => [
      sql`CASE WHEN ${nameEn} ILIKE ${prefix} OR ${nameAr} ILIKE ${prefix} THEN 0 ELSE 1 END`,
      sql`greatest(similarity(${nameEn}, ${q}), similarity(${nameAr}, ${q})) DESC`,
      sql`${nameEn}`,
    ];

    const [projectRows, districtRows, developerRows] = await Promise.all([
      this.db
        .select({
          id: projects.id,
          nameAr: projects.nameAr,
          nameEn: projects.nameEn,
          stage: projects.stage,
          developerNameAr: developers.nameAr,
          developerNameEn: developers.nameEn,
          districtNameAr: district.nameAr,
          districtNameEn: district.nameEn,
          lng: lng(projects.location),
          lat: lat(projects.location),
        })
        .from(projects)
        .innerJoin(developers, eq(developers.id, projects.developerId))
        .innerJoin(district, eq(district.id, projects.districtId))
        .where(
          and(published, or(ilike(projects.nameEn, contains), ilike(projects.nameAr, contains))),
        )
        .orderBy(...rank(projects.nameEn, projects.nameAr), asc(projects.id))
        .limit(limit),
      this.db
        .select({
          id: district.id,
          nameAr: district.nameAr,
          nameEn: district.nameEn,
          governorateNameAr: governorate.nameAr,
          governorateNameEn: governorate.nameEn,
          lng: lng(sql`${district.center}`),
          lat: lat(sql`${district.center}`),
        })
        .from(district)
        .innerJoin(governorate, eq(governorate.id, district.parentId))
        .where(
          and(
            eq(district.level, 'district'),
            offeredDistrict,
            or(ilike(district.nameEn, contains), ilike(district.nameAr, contains)),
          ),
        )
        .orderBy(...rank(sql`${district.nameEn}`, sql`${district.nameAr}`), asc(district.id))
        .limit(limit),
      this.db
        .select({ id: developers.id, nameAr: developers.nameAr, nameEn: developers.nameEn })
        .from(developers)
        .where(
          and(
            developerHasPublished,
            or(ilike(developers.nameEn, contains), ilike(developers.nameAr, contains)),
          ),
        )
        .orderBy(...rank(sql`${developers.nameEn}`, sql`${developers.nameAr}`), asc(developers.id))
        .limit(limit),
    ]);

    return {
      projects: projectRows.map((row) => ({
        id: row.id,
        nameAr: row.nameAr,
        nameEn: row.nameEn,
        stage: row.stage,
        developer: { nameAr: row.developerNameAr, nameEn: row.developerNameEn },
        district: { nameAr: row.districtNameAr, nameEn: row.districtNameEn },
        location: { lng: row.lng, lat: row.lat },
      })),
      districts: districtRows.map((row) => ({
        id: row.id,
        nameAr: row.nameAr,
        nameEn: row.nameEn,
        governorate: { nameAr: row.governorateNameAr, nameEn: row.governorateNameEn },
        center: { lng: row.lng, lat: row.lat },
      })),
      developers: developerRows,
    };
  }

  /**
   * FR-FLT-02: the offered governorates (answer 1), each with its offered districts, by English name.
   * A district is listed under its governorate only, so one under a governorate that is not offered is
   * not listed (it then has no published project either).
   */
  async listFilterAreas(): Promise<FilterGovernorate[]> {
    const [governorateRows, districtRows] = await Promise.all([
      this.db
        .select({
          id: governorate.id,
          nameAr: governorate.nameAr,
          nameEn: governorate.nameEn,
          lng: lng(sql`${governorate.center}`),
          lat: lat(sql`${governorate.center}`),
        })
        .from(governorate)
        .where(and(eq(governorate.level, 'governorate'), offeredGovernorate))
        .orderBy(asc(governorate.nameEn), asc(governorate.id)),
      this.db
        .select({
          id: district.id,
          parentId: district.parentId,
          nameAr: district.nameAr,
          nameEn: district.nameEn,
          lng: lng(sql`${district.center}`),
          lat: lat(sql`${district.center}`),
        })
        .from(district)
        .where(and(eq(district.level, 'district'), offeredDistrict))
        .orderBy(asc(district.nameEn), asc(district.id)),
    ]);

    return governorateRows.map((row) => ({
      id: row.id,
      nameAr: row.nameAr,
      nameEn: row.nameEn,
      center: { lng: row.lng, lat: row.lat },
      districts: districtRows
        .filter((item) => item.parentId === row.id)
        .map((item) => ({
          id: item.id,
          nameAr: item.nameAr,
          nameEn: item.nameEn,
          center: { lng: item.lng, lat: item.lat },
        })),
    }));
  }

  /**
   * FR-AIA-01: the first available units that match, and how many there are, in one statement. The same
   * conditions as the map's filters: published projects (BR-08), available units only (BR-09), so a unit
   * on request is never here.
   */
  async searchAvailableUnits(
    filter: AvailableUnitsFilter,
    sort: AvailableUnitsSort,
    limit: number,
  ): Promise<{ items: AvailableUnit[]; total: number }> {
    const rows = await this.db
      .select({
        id: units.id,
        unitNumber: units.unitNumber,
        propertyTypeId: units.propertyTypeId,
        layoutId: units.layoutId,
        internalAreaSqm: units.internalAreaSqm,
        priceSyp: units.priceSyp,
        projectId: projects.id,
        projectNameAr: projects.nameAr,
        projectNameEn: projects.nameEn,
        stage: projects.stage,
        districtId: district.id,
        districtNameAr: district.nameAr,
        districtNameEn: district.nameEn,
        lastVerifiedAt: projects.lastVerifiedAt,
        total: sql<number>`count(*) OVER ()`.mapWith(Number),
      })
      .from(units)
      .innerJoin(projects, eq(projects.id, units.projectId))
      .innerJoin(district, eq(district.id, projects.districtId))
      .where(
        and(
          ...projectConditions(filter),
          ...unitConditions(filter.unit),
          filter.projectId === null ? undefined : eq(projects.id, filter.projectId),
        ),
      )
      .orderBy(...UNIT_ORDER[sort], asc(units.id))
      .limit(limit);
    return {
      total: rows[0]?.total ?? 0,
      items: rows.map((row) => ({
        id: row.id,
        unitNumber: row.unitNumber,
        propertyTypeId: row.propertyTypeId,
        layoutId: row.layoutId,
        internalAreaSqm: row.internalAreaSqm,
        // An available unit has a price and a published project a verification (FR-DAT-08, FR-DAT-05).
        priceSyp: row.priceSyp as string,
        project: {
          id: row.projectId,
          nameAr: row.projectNameAr,
          nameEn: row.projectNameEn,
          stage: row.stage,
        },
        district: {
          id: row.districtId,
          nameAr: row.districtNameAr,
          nameEn: row.districtNameEn,
        },
        lastVerifiedAt: row.lastVerifiedAt as Date,
      })),
    };
  }

  /**
   * FR-AIA-04: published projects and their available units for general questions. The rules of the map and the
   * search (BR-08, BR-09): a sold, reserved or on-request unit is in no count and no price. With a unit
   * filter a project counts only when one of its units matches; without one it counts without units too.
   */
  private figures(filter: AvailableUnitsFilter) {
    const matching = and(...unitConditions(filter.unit));
    const where = and(
      ...projectConditions(filter),
      filter.projectId === null ? undefined : eq(projects.id, filter.projectId),
      filter.unit ? isNotNull(units.id) : undefined,
    );
    const columns = {
      units: sql<number>`count(${units.id})`.mapWith(Number),
      minPriceSyp: sql<string | null>`min(${units.priceSyp})`,
      maxPriceSyp: sql<string | null>`max(${units.priceSyp})`,
    };
    return { matching, where, columns };
  }

  /** The districts that have a matching project, each with its figures; all other sums follow from them. */
  async figuresByDistrict(filter: AvailableUnitsFilter): Promise<DistrictFigures[]> {
    const { matching, where, columns } = this.figures(filter);
    const rows = await this.db
      .select({
        id: district.id,
        nameAr: district.nameAr,
        nameEn: district.nameEn,
        governorateId: sql<string>`${district.parentId}`,
        projects: sql<number>`count(DISTINCT ${projects.id})`.mapWith(Number),
        ...columns,
      })
      .from(projects)
      .innerJoin(district, eq(district.id, projects.districtId))
      .leftJoin(units, matching)
      .where(where)
      .groupBy(district.id)
      .orderBy(asc(district.nameEn), asc(district.id));
    return rows.map(({ id, nameAr, nameEn, ...row }) => ({
      ...row,
      district: { id, nameAr, nameEn },
    }));
  }

  /** The projects with the most matching units first. */
  async figuresByProject(filter: AvailableUnitsFilter, limit: number): Promise<ProjectFigures[]> {
    const { matching, where, columns } = this.figures(filter);
    const rows = await this.db
      .select({
        id: projects.id,
        nameAr: projects.nameAr,
        nameEn: projects.nameEn,
        districtAr: district.nameAr,
        districtEn: district.nameEn,
        ...columns,
      })
      .from(projects)
      .innerJoin(district, eq(district.id, projects.districtId))
      .leftJoin(units, matching)
      .where(where)
      .groupBy(projects.id, district.id)
      .orderBy(sql`count(${units.id}) DESC`, asc(projects.nameEn), asc(projects.id))
      .limit(limit);
    return rows.map((row) => ({
      id: row.id,
      nameAr: row.nameAr,
      nameEn: row.nameEn,
      district: { nameAr: row.districtAr, nameEn: row.districtEn },
      units: row.units,
      minPriceSyp: row.minPriceSyp,
    }));
  }

  /** The developers with the most matching projects first. */
  async figuresByDeveloper(
    filter: AvailableUnitsFilter,
    limit: number,
  ): Promise<{ items: DeveloperFigures[]; total: number }> {
    const { matching, where } = this.figures(filter);
    const rows = await this.db
      .select({
        id: developers.id,
        nameAr: developers.nameAr,
        nameEn: developers.nameEn,
        projects: sql<number>`count(DISTINCT ${projects.id})`.mapWith(Number),
        total: sql<number>`count(*) OVER ()`.mapWith(Number),
      })
      .from(projects)
      .innerJoin(developers, eq(developers.id, projects.developerId))
      .innerJoin(district, eq(district.id, projects.districtId))
      .leftJoin(units, matching)
      .where(where)
      .groupBy(developers.id)
      .orderBy(sql`count(DISTINCT ${projects.id}) DESC`, asc(developers.nameEn), asc(developers.id))
      .limit(limit);
    return {
      total: rows[0]?.total ?? 0,
      items: rows.map(({ total: _total, ...row }) => row),
    };
  }

  /** The highest price of an available unit of a published project, or null when there is none. */
  async highestAvailablePrice(): Promise<string | null> {
    const [row] = await this.db
      .select({ price: sql<string | null>`max(${units.priceSyp})` })
      .from(units)
      .innerJoin(projects, eq(projects.id, units.projectId))
      .where(and(published, ...unitConditions(null)));
    return row?.price ?? null;
  }

  /**
   * FR-AIA-05: the names nearest to what a broker wrote, the same letters first. Places are the offered
   * governorates and districts, projects the published ones (BR-08), developers those with one.
   */
  async nameCandidates(kind: NameKind, text: string, limit: number): Promise<NameCandidate[]> {
    const asked = plainName(sql`${text}::text`);
    const place = alias(areas, 'place');
    const offeredPlace = sql`CASE WHEN ${place.level} = 'governorate'
      THEN ${place.isActive} OR EXISTS (SELECT 1 FROM projects pp JOIN areas cc
        ON cc.id = pp.district_id WHERE cc.parent_id = ${place.id} AND pp.status = 'published')
      ELSE ${place.isActive} OR EXISTS (SELECT 1 FROM projects pp
        WHERE pp.district_id = ${place.id} AND pp.status = 'published') END`;
    const table = { place, project: projects, developer: developers }[kind];
    const offered = { place: offeredPlace, project: published, developer: developerHasPublished };

    const [ar, en] = [plainName(sql`${table.nameAr}`), plainName(sql`${table.nameEn}`)];
    const similarity = sql<number>`greatest(similarity(${ar}, ${asked}), similarity(${en}, ${asked}))`;
    const exact = sql<boolean>`(${asked} <> '' AND ${asked} IN (${ar}, ${en}))`;
    const rows = await this.db
      .select({
        id: table.id,
        nameAr: table.nameAr,
        nameEn: table.nameEn,
        exact,
        similarity: similarity.mapWith(Number),
        ...(kind === 'place'
          ? {
              level: place.level,
              governorateId: sql<string>`coalesce(${place.parentId}, ${place.id})`,
              lng: lng(sql`${place.center}`),
              lat: lat(sql`${place.center}`),
            }
          : {}),
      })
      .from(table)
      .where(sql`${offered[kind]} AND (${exact} OR ${similarity} > 0)`)
      .orderBy(sql`${exact} DESC`, sql`${similarity} DESC`, sql`${table.nameEn}`, sql`${table.id}`)
      .limit(limit);
    return rows.map((row) => {
      const { id, nameAr, nameEn, level, governorateId } = row;
      return {
        id,
        nameAr,
        nameEn,
        exact: row.exact,
        similarity: row.similarity,
        place:
          level === undefined || governorateId === undefined
            ? null
            : {
                level,
                governorateId,
                center: { lng: row.lng as number, lat: row.lat as number },
              },
      };
    });
  }

  /**
   * BR-17: whether a text names a published project, in any spelling. Names of fewer than 5 letters are words
   * of the language as often as names.
   */
  async namesProject(text: string): Promise<boolean> {
    const said = plainName(sql`${text}::text`);
    const inText = (name: SQL) => sql`(length(${name}) >= 5 AND position(${name} IN ${said}) > 0)`;
    const rows = await this.db
      .select({ id: projects.id })
      .from(projects)
      .where(
        and(
          published,
          or(
            inText(plainName(sql`${projects.nameAr}`)),
            inText(plainName(sql`${projects.nameEn}`)),
          ),
        ),
      )
      .limit(1);
    return rows.length > 0;
  }

  /** FR-AIA-03: the offered districts whose centre lies within the distance, the nearest first. */
  async nearbyDistricts(
    districtId: string,
    meters: number,
    limit: number,
  ): Promise<NearbyDistrict[]> {
    const origin = alias(areas, 'origin');
    return this.db
      .select({
        id: district.id,
        governorateId: sql<string>`${district.parentId}`,
        nameAr: district.nameAr,
        nameEn: district.nameEn,
      })
      .from(district)
      .innerJoin(origin, eq(origin.id, districtId))
      .where(
        and(
          eq(district.level, 'district'),
          sql`${district.id} <> ${origin.id}`,
          offeredDistrict,
          sql`ST_DWithin(${district.center}, ${origin.center}, ${meters})`,
        ),
      )
      .orderBy(sql`ST_Distance(${district.center}, ${origin.center})`, asc(district.id))
      .limit(limit);
  }

  /** FR-FLT-03: the developers that have a published project, by English name. */
  async listFilterDevelopers(): Promise<(Bilingual & { id: string })[]> {
    return this.db
      .select({ id: developers.id, nameAr: developers.nameAr, nameEn: developers.nameEn })
      .from(developers)
      .where(developerHasPublished)
      .orderBy(asc(developers.nameEn), asc(developers.id));
  }

  /**
   * FR-FLT-07, answer 1: the property types and layouts of the available units of published
   * projects, so an item deactivated later is still offered while units use it.
   */
  async usedUnitReferenceIds(): Promise<{ propertyTypeIds: string[]; layoutIds: string[] }> {
    const rows = await this.db
      .selectDistinct({ propertyTypeId: units.propertyTypeId, layoutId: units.layoutId })
      .from(units)
      .innerJoin(projects, eq(projects.id, units.projectId))
      .where(and(published, eq(units.status, 'available')));
    return {
      propertyTypeIds: [...new Set(rows.map((row) => row.propertyTypeId))],
      layoutIds: [...new Set(rows.map((row) => row.layoutId))],
    };
  }

  /**
   * FR-CAT-04: the names of these projects whatever their status, so a catalog can still label an
   * item whose project is no longer published. Names only: nothing else of an unpublished project.
   */
  async projectNames(
    projectIds: readonly string[],
    reader: DatabaseReader = this.db,
  ): Promise<Map<string, Bilingual>> {
    if (projectIds.length === 0) return new Map();
    const rows = await reader
      .select({ id: projects.id, nameAr: projects.nameAr, nameEn: projects.nameEn })
      .from(projects)
      .where(inArray(projects.id, [...projectIds]));
    return new Map(rows.map(({ id, ...names }) => [id, names]));
  }

  /** FR-CAT-04: the numbers of these units whatever their project's status. Numbers only. */
  async unitNumbers(
    unitIds: readonly string[],
    reader: DatabaseReader = this.db,
  ): Promise<Map<string, string>> {
    if (unitIds.length === 0) return new Map();
    const rows = await reader
      .select({ id: units.id, unitNumber: units.unitNumber })
      .from(units)
      .where(inArray(units.id, [...unitIds]));
    return new Map(rows.map((row) => [row.id, row.unitNumber]));
  }
}
