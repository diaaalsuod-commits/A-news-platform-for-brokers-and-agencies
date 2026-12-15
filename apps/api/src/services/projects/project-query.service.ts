import { HttpStatus, Injectable } from '@nestjs/common';
import type {
  AmenityGroup,
  CardDocument,
  CardImage,
  DisplayRate,
  ProjectCard,
  ProjectDisplayQuery,
  ProjectUnit,
  ProjectUnitCard,
  ProjectUnitListResponse,
  ProjectUnitsQuery,
  ReferenceItem,
  ReferenceKind,
  UnitGroup,
} from '@reih/contracts';
import type { Locale } from '@reih/i18n';
import {
  type LatestRate,
  RatesReader,
  ReferenceDataReader,
  SettingsReader,
} from '../../modules/admin/index.js';
import {
  isStale,
  ProjectReadModel,
  type PublishedMedia,
  type PublishedProject,
  type PublishedUnit,
  type PublishedUnitSummary,
  SalesContactReader,
} from '../../modules/content/index.js';
import { type DatabaseReader, DatabaseService } from '../../support/database/index.js';
import { SignedUrls } from '../../support/files/index.js';
import { AppError } from '../../support/http/index.js';
import { pickDescription, pickName, uaeDate } from '../../support/localization/index.js';
import {
  area,
  type Display,
  money,
  moneyPerArea,
  moneyRange,
} from '../../policies/projects/display.policy.js';
import { byListOrder } from '../../policies/projects/order.policy.js';

/** Admin's items by id: what names and orders the ids content stores. */
type Items = ReadonlyMap<string, ReferenceItem>;
interface Named {
  id: string;
  nameAr: string;
  nameEn: string;
}
interface UnitReferences {
  propertyTypes: Items;
  layouts: Items;
  tags: Items;
}

const notFound = () => new AppError('NOT_FOUND', HttpStatus.NOT_FOUND);

/**
 * UC-02.4 to UC-02.7: the project card, the units list and the unit card, for the Broker and the
 * Agency Admin. Owns no table: projects, units, plans and media come from content (published only,
 * BR-08; licensed only, BR-14), names of reference items, rates and settings from admin. A sales
 * contact's numbers are never read here (FR-CNT-01).
 *
 * Every answer is read on one snapshot of the database, so a project unpublished or edited
 * meanwhile is shown whole or not at all, and its statements do not grow with its units (NFR-03).
 */
@Injectable()
export class ProjectQueryService {
  constructor(
    private readonly database: DatabaseService,
    private readonly readModel: ProjectReadModel,
    private readonly contacts: SalesContactReader,
    private readonly reference: ReferenceDataReader,
    private readonly rates: RatesReader,
    private readonly settings: SettingsReader,
    private readonly signedUrls: SignedUrls,
  ) {}

  /** FR-PRJ-01 to FR-PRJ-07, FR-PRJ-09, FR-UNT-01: the whole card in one answer. */
  card(projectId: string, query: ProjectDisplayQuery, language: Locale): Promise<ProjectCard> {
    return this.database.withSnapshot(async (tx) => {
      const project = await this.published(projectId, tx);
      const summary = await this.readModel.unitSummary(projectId, tx);
      const media = await this.readModel.listPublishedMedia(projectId, tx);
      const plans = await this.readModel.listPublishedPlans(projectId, tx);
      const contacts = await this.contacts.listForProject(projectId, tx);
      const settings = await this.settings.get(tx);
      const rate = await this.rates.latest(query.currency, tx);
      const propertyTypes = await this.items('property-types', summary.propertyTypeIds, tx);
      const layouts = await this.items(
        'layouts',
        summary.layouts.map((layout) => layout.layoutId),
        tx,
      );
      const amenities = await this.items('amenities', project.amenityIds, tx);
      const categories = await this.items(
        'amenity-categories',
        [...amenities.values()].flatMap(({ categoryId }) => (categoryId ? [categoryId] : [])),
        tx,
      );

      const display: Display = { areaUnit: query.areaUnit, rate };
      const name = (item: Named) => ({ id: item.id, name: pickName(item, language) });
      const perArea = (unit: { priceAed: string; internalAreaSqm: string }) =>
        moneyPerArea({ amountAed: unit.priceAed, areaSqm: unit.internalAreaSqm }, display);
      return {
        ...projectHeader(project, language),
        description: pickDescription(project, language),
        developer: name(project.developer),
        community: name(project.community),
        verification: {
          date: uaeDate(project.lastVerifiedAt),
          source: project.lastVerificationSource,
          isStale: isStale(project.lastVerifiedAt, settings.staleThresholdDays, new Date()),
          thresholdDays: settings.staleThresholdDays,
        },
        information: {
          expectedHandover: project.expectedHandover,
          actualHandoverDate: project.actualHandoverDate,
          ownershipType: project.ownershipType,
          leaseTermYears: project.leaseTermYears,
          propertyTypes: [...propertyTypes.values()].sort(byListOrder).map(name),
          priceRange: moneyRange(summary.price, display),
          pricePerAreaRange: summary.perSqm && {
            min: perArea(summary.perSqm.min),
            max: perArea(summary.perSqm.max),
          },
          availableUnits: summary.available,
          totalUnits: summary.total,
          serviceCharge:
            project.serviceChargeAedPerSqm === null
              ? null
              : moneyPerArea({ amountAed: project.serviceChargeAedPerSqm, areaSqm: '1' }, display),
        },
        gallery: media.filter(isImage).map((file) => this.image(file)),
        unitGroups: unitGroups(summary, layouts, display, language),
        amenityGroups: amenityGroups(amenities, categories, language),
        paymentPlans: plans.map((plan) => ({
          ...plan,
          milestones: plan.milestones.map(({ labelAr, labelEn, ...milestone }) => ({
            ...milestone,
            label: pickName({ nameAr: labelAr, nameEn: labelEn }, language),
          })),
        })),
        documents: media.filter((file) => !isImage(file)).map((file) => this.document(file)),
        seller: {
          developer: {
            ...name(project.developer),
            logoUrl: project.developer.logoKey && this.signedUrls.sign(project.developer.logoKey),
          },
          contacts: contacts.map(({ id, fullName, title, languages }) => ({
            id,
            fullName,
            title,
            languages,
          })),
        },
        areaUnit: query.areaUnit,
        rate: shownRate(rate),
      };
    });
  }

  /** FR-UNT-03: one page of the project's units, sorted and filtered in the database. */
  units(
    projectId: string,
    query: ProjectUnitsQuery,
    language: Locale,
  ): Promise<ProjectUnitListResponse> {
    return this.database.withSnapshot(async (tx) => {
      const project = await this.published(projectId, tx);
      const { status, layoutId, sort, order, page, pageSize } = query;
      const layoutOrder = sort === 'layout' ? await this.layoutOrder(projectId, tx) : [];
      const { items, total } = await this.readModel.listPublishedUnits(
        { projectId, status, layoutId, sort, order, layoutOrder, page, pageSize },
        tx,
      );
      const references = await this.unitReferences(items, tx);
      const rate = await this.rates.latest(query.currency, tx);
      const display: Display = { areaUnit: query.areaUnit, rate };
      return {
        items: items.map((unit) => shownUnit(unit, references, display, language)),
        total,
        page,
        pageSize,
        project: projectHeader(project, language),
        areaUnit: query.areaUnit,
        rate: shownRate(rate),
      };
    });
  }

  /** FR-UNT-02: the unit card. A unit of another project is not found. */
  unit(
    projectId: string,
    unitId: string,
    query: ProjectDisplayQuery,
    language: Locale,
  ): Promise<ProjectUnitCard> {
    return this.database.withSnapshot(async (tx) => {
      const project = await this.published(projectId, tx);
      const unit = await this.readModel.findPublishedUnit(projectId, unitId, tx);
      if (!unit) throw notFound();
      const media = await this.readModel.listPublishedMedia(projectId, tx);
      const references = await this.unitReferences([unit], tx);
      const levels = await this.items('unit-levels', present(unit.unitLevelId), tx);
      const furnishing = await this.items('furnishing-types', present(unit.furnishingTypeId), tx);
      const rate = await this.rates.latest(query.currency, tx);

      const floorPlan = media.find((file) => file.type === 'floor_plan' && file.unitId === unitId);
      const image = media.find(isImage);
      return {
        ...shownUnit(unit, references, { areaUnit: query.areaUnit, rate }, language),
        totalArea: unit.totalAreaSqm === null ? null : area(unit.totalAreaSqm, query.areaUnit),
        bathrooms: unit.bathrooms,
        unitLevel: unit.unitLevelId === null ? null : named(levels, unit.unitLevelId, language),
        furnishingType:
          unit.furnishingTypeId === null
            ? null
            : named(furnishing, unit.furnishingTypeId, language),
        floorPlan: floorPlan ? this.document(floorPlan) : null,
        image: image ? this.image(image) : null,
        project: projectHeader(project, language),
        areaUnit: query.areaUnit,
        rate: shownRate(rate),
      };
    });
  }

  // ---------------------------------------------------------------- reads

  /** BR-08: a draft, an archived and an unknown project are the same 404. */
  private async published(projectId: string, tx: DatabaseReader): Promise<PublishedProject> {
    const project = await this.readModel.findPublished(projectId, tx);
    if (!project) throw notFound();
    return project;
  }

  /** Items in any state: what a record uses is shown even when it was deactivated later. */
  private async items(
    kind: ReferenceKind,
    ids: readonly string[],
    tx: DatabaseReader,
  ): Promise<Items> {
    const items = await this.reference.findByIds(kind, ids, tx);
    return new Map(items.map((item) => [item.id, item]));
  }

  private async unitReferences(
    units: readonly PublishedUnit[],
    tx: DatabaseReader,
  ): Promise<UnitReferences> {
    const of = (kind: ReferenceKind, ids: string[]) => this.items(kind, ids, tx);
    return {
      propertyTypes: await of(
        'property-types',
        units.map((unit) => unit.propertyTypeId),
      ),
      layouts: await of(
        'layouts',
        units.map((unit) => unit.layoutId),
      ),
      tags: await of(
        'unit-tags',
        units.flatMap((unit) => unit.tagIds),
      ),
    };
  }

  /** The project's layouts in admin's order, which content does not know. */
  private async layoutOrder(projectId: string, tx: DatabaseReader): Promise<string[]> {
    const { layouts } = await this.readModel.unitSummary(projectId, tx);
    const items = await this.items(
      'layouts',
      layouts.map((layout) => layout.layoutId),
      tx,
    );
    return [...items.values()].sort(byListOrder).map((item) => item.id);
  }

  // ---------------------------------------------------------------- files (SRS 3.2)

  private image({ id, title, fileKey }: PublishedMedia): CardImage {
    return { id, title, url: this.signedUrls.sign(fileKey) };
  }

  private document(file: PublishedMedia): CardDocument {
    const { id, type, title, mimeType, sizeBytes, fileKey } = file;
    return {
      id,
      type,
      title,
      mimeType,
      sizeBytes,
      url: this.signedUrls.sign(fileKey),
      downloadUrl: this.signedUrls.sign(fileKey, { download: true }),
    };
  }
}

// ------------------------------------------------------------------ answers

const isImage = (file: PublishedMedia) => file.type === 'image';
const present = (id: string | null) => (id === null ? [] : [id]);

const shownRate = (rate: LatestRate | null): DisplayRate | null =>
  rate && {
    currency: rate.code,
    aedPerUnit: rate.aedPerUnit,
    effectiveDate: rate.effectiveDate,
  };

function itemOf(items: Items, id: string): ReferenceItem {
  const item = items.get(id);
  // The foreign keys of units and project_amenities make this impossible.
  if (!item) throw new Error(`Reference item ${id} is missing`);
  return item;
}

function named(items: Items, id: string, language: Locale): { id: string; name: string } {
  return { id, name: pickName(itemOf(items, id), language) };
}

function layoutOf(layouts: Items, id: string, language: Locale) {
  return { ...named(layouts, id, language), bedrooms: itemOf(layouts, id).bedrooms ?? 0 };
}

/** FR-PRJ-09, BR-06: an upcoming project is preliminary wherever its name is shown. */
function projectHeader(project: PublishedProject, language: Locale) {
  return {
    id: project.id,
    name: pickName(project, language),
    stage: project.stage,
    isPreliminary: project.stage === 'upcoming',
    expectedLaunchDate: project.expectedLaunchDate,
  };
}

/** FR-UNT-01: a group for each layout that has a unit, in admin's order. */
function unitGroups(
  summary: PublishedUnitSummary,
  layouts: Items,
  display: Display,
  language: Locale,
): UnitGroup[] {
  return [...summary.layouts]
    .sort((a, b) => byListOrder(itemOf(layouts, a.layoutId), itemOf(layouts, b.layoutId)))
    .map(({ layoutId, available, total, lowestPriceAed }) => ({
      layout: layoutOf(layouts, layoutId, language),
      availableUnits: available,
      totalUnits: total,
      lowestPrice: lowestPriceAed === null ? null : money(lowestPriceAed, display),
    }));
}

/** FR-PRJ-04: the project's amenities under their categories, both in admin's order. */
function amenityGroups(amenities: Items, categories: Items, language: Locale): AmenityGroup[] {
  const sorted = [...amenities.values()].sort(byListOrder);
  return [...categories.values()].sort(byListOrder).map((category) => ({
    ...named(categories, category.id, language),
    amenities: sorted
      .filter((amenity) => amenity.categoryId === category.id)
      .map((amenity) => ({ ...named(amenities, amenity.id, language), icon: amenity.icon })),
  }));
}

/** FR-UNT-02: a unit as the list and its card show it. Its price is already null when on request. */
function shownUnit(
  unit: PublishedUnit,
  { propertyTypes, layouts, tags }: UnitReferences,
  display: Display,
  language: Locale,
): ProjectUnit {
  const { priceAed, internalAreaSqm } = unit;
  return {
    id: unit.id,
    unitNumber: unit.unitNumber,
    propertyType: named(propertyTypes, unit.propertyTypeId, language),
    layout: layoutOf(layouts, unit.layoutId, language),
    size: area(internalAreaSqm, display.areaUnit),
    floorLabel: unit.floorLabel,
    view: unit.view,
    price: priceAed === null ? null : money(priceAed, display),
    pricePerArea:
      priceAed === null
        ? null
        : moneyPerArea({ amountAed: priceAed, areaSqm: internalAreaSqm }, display),
    status: unit.status,
    tags: unit.tagIds
      .map((id) => itemOf(tags, id))
      .sort(byListOrder)
      .map((tag) => named(tags, tag.id, language)),
  };
}
