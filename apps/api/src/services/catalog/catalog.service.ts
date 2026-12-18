import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import {
  BASE_CURRENCY,
  MARKET,
  type AddCatalogItemRequest,
  type CatalogDetail,
  type CatalogItemAdded,
  type CatalogListQuery,
  type CatalogListResponse,
  type CatalogSettings,
  type CatalogSummary,
  type CatalogVersion,
  type CreateCatalogRequest,
  type DisplayRate,
  type DuplicateCatalogRequest,
  type ReorderCatalogItemsRequest,
  type UpdateCatalogItemRequest,
  type UpdateCatalogRequest,
} from '@reih/contracts';
import type { Locale } from '@reih/i18n';
import { byListOrder, type LatestRate, RatesReader, ReferenceDataReader } from '../admin/index.js';
import { AgencyService } from '../agency/index.js';
import { UserDirectory } from '../auth/index.js';
import { ProjectReadModel } from '../content/index.js';
import {
  type DatabaseReader,
  DatabaseService,
  isUniqueViolation,
} from '../../support/database/index.js';
import { SignedUrls } from '../../support/files/index.js';
import { AppError, type RequestUser } from '../../support/http/index.js';
import { area, type Display, money, pickName } from '../../support/localization/index.js';
import { CatalogPdfQueue } from '../../support/queue/index.js';
import {
  groupItems,
  isExactOrder,
  levelOf,
  nextPosition,
  removedWith,
} from '../../policies/catalog/item.policy.js';
import { buildSnapshot, type SnapshotProject } from '../../policies/catalog/snapshot.policy.js';
import {
  canRetry,
  errorCodeOf,
  isRunning,
  jobIdOf,
  stuckBefore,
} from '../../policies/catalog/version.policy.js';
import {
  type CatalogRow,
  CatalogRepository,
  type ItemRow,
  type VersionSummaryRow,
} from '../../repositories/catalog/catalog.repository.js';

const notFound = () => new AppError('NOT_FOUND', HttpStatus.NOT_FOUND);
const validationFailed = (path: string, code: string) =>
  new AppError('VALIDATION_FAILED', HttpStatus.BAD_REQUEST, { issues: [{ path, code }] });

function settingsOf(row: CatalogRow): CatalogSettings {
  return {
    language: row.language,
    currency: row.currencyCode,
    areaUnit: row.areaUnit,
    showPrices: row.showPrices,
    showPaymentPlans: row.showPaymentPlans,
    showAmenities: row.showAmenities,
    showDeveloper: row.showDeveloper,
    showBrokerContact: row.showBrokerContact,
  };
}

const shownRate = (rate: LatestRate | null): DisplayRate | null =>
  rate && { currency: rate.code, aedPerUnit: rate.aedPerUnit, effectiveDate: rate.effectiveDate };

/**
 * UC-03.1 to UC-03.7: a broker's catalogs. Every catalog is its owner's alone (BR-12): another
 * user's catalog, a deleted one and an unknown id are the same 404. Projects and units come from
 * content's read model, published only (BR-08); names of reference items and rates from admin;
 * branding from agency; the broker's own details from auth.
 */
@Injectable()
export class CatalogService {
  private readonly logger = new Logger(CatalogService.name);

  constructor(
    private readonly catalogs: CatalogRepository,
    private readonly database: DatabaseService,
    private readonly readModel: ProjectReadModel,
    private readonly reference: ReferenceDataReader,
    private readonly rates: RatesReader,
    private readonly agencies: AgencyService,
    private readonly users: UserDirectory,
    private readonly queue: CatalogPdfQueue,
    private readonly signedUrls: SignedUrls,
  ) {}

  // ---------------------------------------------------------------- catalogs (FR-CAT-01, FR-CAT-07)

  /** FR-CAT-01: a new catalog. Its language, currency and area unit start from the broker's own. */
  async create(user: RequestUser, body: CreateCatalogRequest): Promise<CatalogSummary> {
    const profile = await this.users.catalogProfile(user.id);
    const currency =
      profile && (await this.isUsableCurrency(profile.preferences.currency))
        ? profile.preferences.currency
        : BASE_CURRENCY;
    const row = await this.catalogs.create({
      ownerId: user.id,
      title: body.title,
      clientName: body.clientName ?? null,
      language: profile?.preferences.language ?? MARKET.defaultLanguage,
      currencyCode: currency,
      areaUnit: profile?.preferences.areaUnit ?? 'sqm',
      showPrices: true,
      showPaymentPlans: true,
      showAmenities: true,
      showDeveloper: true,
      showBrokerContact: true,
    });
    return summaryOf(row, { projects: 0, units: 0 }, null);
  }

  /** FR-CAT-07: the caller's catalogs, with search on the title and the client name. */
  async list(user: RequestUser, query: CatalogListQuery): Promise<CatalogListResponse> {
    const { items, total } = await this.catalogs.list(user.id, query);
    return {
      items: items.map((row) =>
        summaryOf(row, { projects: row.projectCount, units: row.unitCount }, row.lastVersion),
      ),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /**
   * The builder: settings, items grouped by project, and versions. Everything is read on one
   * snapshot of the database. An item whose project is no longer published is marked orphaned
   * (FR-CAT-04, Q1 of the Phase 7 plan): worked out here, with no stored flag.
   */
  detail(user: RequestUser, catalogId: string, language: Locale): Promise<CatalogDetail> {
    return this.database.withSnapshot(async (tx) => {
      const catalog = await this.owned(user, catalogId, tx);
      const items = await this.catalogs.items(catalogId, tx);
      const groups = groupItems(items);
      const rate = await this.rates.latest(catalog.currencyCode, tx);
      const display: Display = {
        areaUnit: catalog.areaUnit,
        rate: rate && { code: rate.code, aedPerUnit: rate.aedPerUnit },
      };
      const labels = await this.readModel.projectNames(
        groups.map((group) => group.project.projectId),
        tx,
      );
      const unitNumbers = await this.readModel.unitNumbers(
        items.flatMap((item) => (item.unitId ? [item.unitId] : [])),
        tx,
      );

      const projects: CatalogDetail['projects'] = [];
      for (const { project: projectItem, units } of groups) {
        const label = labels.get(projectItem.projectId);
        const published = await this.readModel.findPublished(projectItem.projectId, tx);
        const plans = published ? await this.readModel.listPublishedPlans(published.id, tx) : [];
        const shownUnits = [];
        for (const unitItem of units) {
          const unit = published
            ? await this.readModel.findPublishedUnit(published.id, unitItem.unitId as string, tx)
            : null;
          const layouts = unit
            ? await this.reference.findByIds('layouts', [unit.layoutId], tx)
            : [];
          shownUnits.push({
            itemId: unitItem.id,
            unitId: unitItem.unitId as string,
            unitNumber: unitNumbers.get(unitItem.unitId as string) ?? '',
            details: unit && {
              layout: layouts[0] ? pickName(layouts[0], language) : '',
              size: area(unit.internalAreaSqm, catalog.areaUnit),
              view: unit.view,
              status: unit.status,
              price: unit.priceAed === null ? null : money(unit.priceAed, display),
            },
            note: unitItem.note,
            noteVisibility: unitItem.noteVisibility,
          });
        }
        projects.push({
          itemId: projectItem.id,
          projectId: projectItem.projectId,
          name: label ? pickName(label, language) : '',
          orphaned: published === null,
          details: published && {
            developer: pickName(published.developer, language),
            community: pickName(published.community, language),
            stage: published.stage,
            isPreliminary: published.stage === 'upcoming',
            expectedLaunchDate: published.expectedLaunchDate,
            expectedHandover: published.expectedHandover,
            paymentPlans: plans.map(({ id, name, isDefault }) => ({ id, name, isDefault })),
          },
          paymentPlanId: projectItem.paymentPlanId,
          note: projectItem.note,
          noteVisibility: projectItem.noteVisibility,
          units: shownUnits,
        });
      }
      const versions = await this.catalogs.versions(catalogId, tx);
      const now = new Date();
      return {
        id: catalog.id,
        title: catalog.title,
        clientName: catalog.clientName,
        settings: settingsOf(catalog),
        projectCount: groups.length,
        unitCount: groups.reduce((sum, group) => sum + group.units.length, 0),
        projects,
        areaUnit: catalog.areaUnit,
        rate: shownRate(rate),
        versions: versions.map((version) => this.versionOf(version, now)),
        createdAt: catalog.createdAt.toISOString(),
        updatedAt: catalog.updatedAt.toISOString(),
      };
    });
  }

  /** FR-CAT-03, FR-CAT-07: rename and settings. A currency must be enabled (or AED). */
  async update(
    user: RequestUser,
    catalogId: string,
    body: UpdateCatalogRequest,
  ): Promise<CatalogSummary> {
    if (body.currency !== undefined && !(await this.isUsableCurrency(body.currency))) {
      throw new AppError('CURRENCY_NOT_ENABLED', HttpStatus.BAD_REQUEST);
    }
    const { currency, ...rest } = body;
    await this.catalogs.transaction(async (tx) => {
      if (!(await this.catalogs.lockOwned(tx, user.id, catalogId))) throw notFound();
      await this.catalogs.update(
        tx,
        catalogId,
        defined({ ...rest, currencyCode: currency }),
        new Date(),
      );
    });
    return this.summary(user, catalogId);
  }

  /** FR-CAT-07: a soft delete; its versions and PDFs stay (BR-11). */
  async remove(user: RequestUser, catalogId: string): Promise<void> {
    if (!(await this.catalogs.softDelete(user.id, catalogId, new Date()))) throw notFound();
  }

  /** FR-CAT-07: a copy with the same settings and items, and no versions. */
  async duplicate(
    user: RequestUser,
    catalogId: string,
    body: DuplicateCatalogRequest,
  ): Promise<CatalogSummary> {
    const copyId = await this.catalogs.transaction(async (tx) => {
      const source = await this.catalogs.lockOwned(tx, user.id, catalogId);
      if (!source) throw notFound();
      const { id: _id, createdAt: _created, updatedAt: _updated, ...values } = source;
      const copy = await this.catalogs.create({ ...values, title: body.title ?? source.title }, tx);
      for (const item of await this.catalogs.items(catalogId, tx)) {
        const { id: _itemId, catalogId: _catalogId, ...rest } = item;
        await this.catalogs.insertItem(tx, { ...rest, catalogId: copy.id });
      }
      return copy.id;
    });
    return this.summary(user, copyId);
  }

  // ---------------------------------------------------------------- items (FR-CAT-01, FR-CAT-02)

  /**
   * FR-CAT-01, FR-PRJ-08, FR-UNT-04: adds a published project, or a unit of one, which then appears
   * under its project (the project item is added with it when missing). Something already in the
   * catalog is 409 ALREADY_IN_CATALOG.
   */
  async addItem(
    user: RequestUser,
    catalogId: string,
    body: AddCatalogItemRequest,
  ): Promise<CatalogItemAdded> {
    try {
      return await this.catalogs.transaction(async (tx) => {
        if (!(await this.catalogs.lockOwned(tx, user.id, catalogId))) throw notFound();
        // BR-08: a draft, an archived and an unknown project are the same 404.
        if (!(await this.readModel.findPublished(body.projectId, tx))) throw notFound();
        if (
          body.unitId !== undefined &&
          !(await this.readModel.findPublishedUnit(body.projectId, body.unitId, tx))
        ) {
          throw notFound();
        }
        const items = await this.catalogs.items(catalogId, tx);
        let projectItem = items.find(
          (item) => item.unitId === null && item.projectId === body.projectId,
        );
        const now = new Date();
        let added: ItemRow;
        if (body.unitId === undefined) {
          if (projectItem) throw alreadyInCatalog();
          projectItem = await this.catalogs.insertItem(tx, {
            catalogId,
            projectId: body.projectId,
            unitId: null,
            position: nextPosition(levelOf(items, null)),
          });
          added = projectItem;
        } else {
          if (items.some((item) => item.unitId === body.unitId)) throw alreadyInCatalog();
          projectItem ??= await this.catalogs.insertItem(tx, {
            catalogId,
            projectId: body.projectId,
            unitId: null,
            position: nextPosition(levelOf(items, null)),
          });
          added = await this.catalogs.insertItem(tx, {
            catalogId,
            projectId: body.projectId,
            unitId: body.unitId,
            position: nextPosition(levelOf(items, projectItem)),
          });
        }
        await this.catalogs.touch(tx, catalogId, now);
        const all = await this.catalogs.items(catalogId, tx);
        return {
          itemId: added.id,
          projectItemId: projectItem.id,
          projectCount: all.filter((item) => item.unitId === null).length,
          unitCount: all.filter((item) => item.unitId !== null).length,
        };
      });
    } catch (error) {
      // The unique key is the guard behind the row lock.
      if (isUniqueViolation(error, 'catalog_items_catalog_id_project_id_unit_id_key')) {
        throw alreadyInCatalog();
      }
      throw error;
    }
  }

  /**
   * FR-CAT-02: the payment plan shown (a project item only: one of the project's published plans,
   * or null for its default), the note and who it is for.
   */
  async updateItem(
    user: RequestUser,
    catalogId: string,
    itemId: string,
    body: UpdateCatalogItemRequest,
  ): Promise<void> {
    await this.catalogs.transaction(async (tx) => {
      if (!(await this.catalogs.lockOwned(tx, user.id, catalogId))) throw notFound();
      const item = (await this.catalogs.items(catalogId, tx)).find((row) => row.id === itemId);
      if (!item) throw notFound();
      if (body.paymentPlanId !== undefined && body.paymentPlanId !== null) {
        if (item.unitId !== null) throw validationFailed('paymentPlanId', 'project_item_only');
        const plans = await this.readModel.listPublishedPlans(item.projectId, tx);
        if (!plans.some((plan) => plan.id === body.paymentPlanId)) {
          throw validationFailed('paymentPlanId', 'not_found');
        }
      } else if (body.paymentPlanId === null && item.unitId !== null) {
        throw validationFailed('paymentPlanId', 'project_item_only');
      }
      const now = new Date();
      await this.catalogs.updateItem(tx, itemId, defined(body), now);
      await this.catalogs.touch(tx, catalogId, now);
    });
  }

  /** FR-CAT-02: removes an item; a project item takes its units with it. */
  async removeItem(user: RequestUser, catalogId: string, itemId: string): Promise<void> {
    await this.catalogs.transaction(async (tx) => {
      if (!(await this.catalogs.lockOwned(tx, user.id, catalogId))) throw notFound();
      const items = await this.catalogs.items(catalogId, tx);
      const item = items.find((row) => row.id === itemId);
      if (!item) throw notFound();
      await this.catalogs.deleteItems(
        tx,
        removedWith(items, item).map((row) => row.id),
      );
      await this.catalogs.touch(tx, catalogId, new Date());
    });
  }

  /**
   * FR-CAT-02: the new order of one level (the projects, or one project's units). It must name every
   * item of that level once: an order made from an out-of-date list is 409 ORDER_OUT_OF_DATE.
   */
  async reorder(
    user: RequestUser,
    catalogId: string,
    body: ReorderCatalogItemsRequest,
  ): Promise<void> {
    await this.catalogs.transaction(async (tx) => {
      if (!(await this.catalogs.lockOwned(tx, user.id, catalogId))) throw notFound();
      const items = await this.catalogs.items(catalogId, tx);
      let parent: ItemRow | null = null;
      if (body.projectItemId !== null) {
        parent =
          items.find((item) => item.id === body.projectItemId && item.unitId === null) ?? null;
        if (!parent) throw notFound();
      }
      if (!isExactOrder(levelOf(items, parent), body.itemIds)) {
        throw new AppError('ORDER_OUT_OF_DATE', HttpStatus.CONFLICT);
      }
      const now = new Date();
      await this.catalogs.setPositions(tx, body.itemIds, now);
      await this.catalogs.touch(tx, catalogId, now);
    });
  }

  // ---------------------------------------------------------------- versions (FR-CAT-04 to FR-CAT-06)

  /**
   * UC-03.5, UC-03.6: freezes the catalog in a snapshot (BR-11) and queues its PDF. Projects that
   * are no longer published are left out (FR-CAT-04). Refused while another version of the catalog
   * is queued or generating (409 GENERATION_IN_PROGRESS) and when nothing published is left
   * (400 CATALOG_EMPTY). When the queue refuses the job, the version is failed with
   * QUEUE_UNAVAILABLE and the answer is 503; a retry can start it later.
   */
  async generate(user: RequestUser, catalogId: string): Promise<CatalogVersion> {
    const requestedAt = new Date();
    const read = await this.database.withSnapshot((tx) =>
      this.readForSnapshot(user, catalogId, tx),
    );
    const [agency, profile] = await Promise.all([
      user.agencyId === null ? null : this.agencies.getBranding(user.agencyId),
      this.users.catalogProfile(user.id),
    ]);
    if (!agency || !profile) throw notFound();

    const version = await this.catalogs.transaction(async (tx) => {
      const catalog = await this.catalogs.lockOwned(tx, user.id, catalogId);
      if (!catalog) throw notFound();
      const now = new Date();
      const versions = await this.catalogs.versions(catalogId, tx);
      if (versions.some((row) => isRunning(row, now))) {
        throw new AppError('GENERATION_IN_PROGRESS', HttpStatus.CONFLICT);
      }
      const versionNo = (await this.catalogs.lastVersionNo(tx, catalogId)) + 1;
      const snapshot = buildSnapshot({
        catalog: {
          id: catalog.id,
          title: catalog.title,
          clientName: catalog.clientName,
          versionNo,
        },
        settings: snapshotSettings(read.catalog),
        requestedAt,
        rate: read.rate,
        agency,
        broker: { ...profile, photoKey: profile.photoKey },
        projects: read.projects,
      });
      return this.catalogs.insertVersion(tx, {
        catalogId,
        versionNo,
        snapshot,
        exchangeRateId: read.rate?.rateId ?? null,
        aedPerUnitUsed: read.rate?.aedPerUnit ?? null,
        requestedBy: user.id,
      });
    });
    await this.enqueue(version);
    return this.versionOf(version, new Date());
  }

  /** FR-CAT-05: a version's status and progress; its signed link once it is ready. */
  async version(user: RequestUser, catalogId: string, versionNo: number): Promise<CatalogVersion> {
    await this.owned(user, catalogId);
    const version = await this.catalogs.findVersion(catalogId, versionNo);
    if (!version) throw notFound();
    return this.versionOf(version, new Date());
  }

  /**
   * FR-CAT-05: starts a failed version again, from the same frozen snapshot (Q4 of the Phase 7
   * plan); a version lost for 10 minutes too (Q7). Anything else is 409 VERSION_NOT_RETRYABLE.
   */
  async retry(user: RequestUser, catalogId: string, versionNo: number): Promise<CatalogVersion> {
    const version = await this.catalogs.transaction(async (tx) => {
      if (!(await this.catalogs.lockOwned(tx, user.id, catalogId))) throw notFound();
      const row = await this.catalogs.findVersion(catalogId, versionNo, tx);
      if (!row) throw notFound();
      const now = new Date();
      if (
        !canRetry(row, now) ||
        !(await this.catalogs.requeue(tx, row.id, stuckBefore(now), now))
      ) {
        throw new AppError('VERSION_NOT_RETRYABLE', HttpStatus.CONFLICT);
      }
      return { ...row, status: 'queued' as const, progress: 0, errorMessage: null, updatedAt: now };
    });
    await this.enqueue(version);
    return this.versionOf(version, new Date());
  }

  // ---------------------------------------------------------------- helpers

  /** Adds the job; when Redis refuses it, the version is failed so that a retry can start it. */
  private async enqueue(version: VersionSummaryRow): Promise<void> {
    try {
      await this.queue.add(
        { catalogVersionId: version.id },
        { jobId: jobIdOf(version.id, version.attempts) },
      );
    } catch (error) {
      // The error's name only: a client library's message is not logged (log-safety rules).
      this.logger.warn(
        { versionId: version.id, errorName: error instanceof Error ? error.name : typeof error },
        'catalog-pdf job not queued',
      );
      await this.catalogs.markFailed(version.id, 'QUEUE_UNAVAILABLE', new Date());
      throw new AppError('SERVICE_UNAVAILABLE', HttpStatus.SERVICE_UNAVAILABLE);
    }
  }

  /** What the snapshot is built from, read on one snapshot of the database. */
  private async readForSnapshot(user: RequestUser, catalogId: string, tx: DatabaseReader) {
    const catalog = await this.owned(user, catalogId, tx);
    const rate = await this.rates.latest(catalog.currencyCode, tx);
    const projects: SnapshotProject[] = [];
    for (const { project: item, units } of groupItems(await this.catalogs.items(catalogId, tx))) {
      const project = await this.readModel.findPublished(item.projectId, tx);
      // FR-CAT-04: a project that is no longer published is left out of new versions.
      if (!project) continue;
      const media = await this.readModel.listPublishedMedia(project.id, tx);
      const plans = await this.readModel.listPublishedPlans(project.id, tx);
      const amenities = [...(await this.reference.findByIds('amenities', project.amenityIds, tx))];
      const categoryIds = amenities.flatMap((amenity) => amenity.categoryId ?? []);
      const categories = [
        ...(await this.reference.findByIds('amenity-categories', categoryIds, tx)),
      ];
      const shownUnits: SnapshotProject['units'] = [];
      for (const unitItem of units) {
        const unit = await this.readModel.findPublishedUnit(
          project.id,
          unitItem.unitId as string,
          tx,
        );
        if (!unit) continue;
        const [propertyType] = await this.reference.findByIds(
          'property-types',
          [unit.propertyTypeId],
          tx,
        );
        const [layout] = await this.reference.findByIds('layouts', [unit.layoutId], tx);
        if (!propertyType || !layout) continue;
        shownUnits.push({
          unit,
          propertyType,
          layout,
          note: unitItem.note,
          noteVisibility: unitItem.noteVisibility,
        });
      }
      projects.push({
        project,
        media,
        plans,
        amenities: amenities.sort(byListOrder),
        amenityCategories: categories.sort(byListOrder),
        units: shownUnits,
        paymentPlanId: item.paymentPlanId,
        note: item.note,
        noteVisibility: item.noteVisibility,
      });
    }
    if (projects.length === 0) throw new AppError('CATALOG_EMPTY', HttpStatus.BAD_REQUEST);
    return { catalog, rate, projects };
  }

  private async owned(
    user: RequestUser,
    catalogId: string,
    reader?: DatabaseReader,
  ): Promise<CatalogRow> {
    const catalog = await this.catalogs.findOwned(user.id, catalogId, reader);
    if (!catalog) throw notFound();
    return catalog;
  }

  private async summary(user: RequestUser, catalogId: string): Promise<CatalogSummary> {
    const catalog = await this.owned(user, catalogId);
    const counts = await this.catalogs.counts([catalogId]);
    const [latest] = await this.catalogs.versions(catalogId);
    return summaryOf(catalog, counts.get(catalogId) ?? { projects: 0, units: 0 }, latest ?? null);
  }

  /** AED, or a currency the Platform Admin enabled (FR-ADM-05). */
  private async isUsableCurrency(code: string): Promise<boolean> {
    return code === BASE_CURRENCY || this.rates.isEnabledCurrency(code);
  }

  private versionOf(version: VersionSummaryRow, now: Date): CatalogVersion {
    const ready = version.status === 'ready' && version.pdfPath !== null;
    return {
      versionNo: version.versionNo,
      status: version.status,
      progress: version.progress,
      errorCode: version.status === 'ready' ? null : errorCodeOf(version.errorMessage),
      requestedAt: version.createdAt.toISOString(),
      generatedAt: version.generatedAt?.toISOString() ?? null,
      language: version.language,
      rate: version.rate,
      downloadUrl: ready
        ? this.signedUrls.sign(version.pdfPath as string, { download: true })
        : null,
      canRetry: canRetry(version, now),
    };
  }
}

// ------------------------------------------------------------------ answers

const alreadyInCatalog = () => new AppError('ALREADY_IN_CATALOG', HttpStatus.CONFLICT);

/** Only the keys that were sent: a field left out of a PATCH stays as it is. */
function defined<T extends object>(values: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}

function snapshotSettings(row: CatalogRow) {
  return {
    language: row.language,
    currencyCode: row.currencyCode,
    areaUnit: row.areaUnit,
    showPrices: row.showPrices,
    showPaymentPlans: row.showPaymentPlans,
    showAmenities: row.showAmenities,
    showDeveloper: row.showDeveloper,
    showBrokerContact: row.showBrokerContact,
  };
}

function summaryOf(
  row: CatalogRow,
  counts: { projects: number; units: number },
  last: Pick<
    VersionSummaryRow,
    'versionNo' | 'status' | 'progress' | 'createdAt' | 'generatedAt'
  > | null,
): CatalogSummary {
  return {
    id: row.id,
    title: row.title,
    clientName: row.clientName,
    projectCount: counts.projects,
    unitCount: counts.units,
    lastVersion: last && {
      versionNo: last.versionNo,
      status: last.status,
      progress: last.progress,
      requestedAt: last.createdAt.toISOString(),
      generatedAt: last.generatedAt?.toISOString() ?? null,
    },
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
