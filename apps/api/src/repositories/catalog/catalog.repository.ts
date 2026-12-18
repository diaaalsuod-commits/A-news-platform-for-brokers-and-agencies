import { Inject, Injectable } from '@nestjs/common';
import type {
  AreaUnit,
  CatalogGenerationError,
  DisplayRate,
  CatalogSnapshot,
  GenerationStatus,
  LangCode,
  NoteVisibility,
} from '@reih/contracts';
import { and, asc, desc, eq, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  containsPattern,
  DATABASE,
  type DatabaseReader,
  type DatabaseTransaction,
} from '../../support/database/index.js';
import { catalogItems, catalogs, catalogVersions } from '../../models/catalog/catalog.model.js';

export interface CatalogRow {
  id: string;
  ownerId: string;
  title: string;
  clientName: string | null;
  language: LangCode;
  currencyCode: string;
  areaUnit: AreaUnit;
  showPrices: boolean;
  showPaymentPlans: boolean;
  showAmenities: boolean;
  showDeveloper: boolean;
  showBrokerContact: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type CatalogValues = Omit<CatalogRow, 'id' | 'createdAt' | 'updatedAt'>;
export type CatalogChanges = Partial<Omit<CatalogValues, 'ownerId'>>;

export interface ItemRow {
  id: string;
  catalogId: string;
  projectId: string;
  unitId: string | null;
  position: number;
  paymentPlanId: string | null;
  note: string | null;
  noteVisibility: NoteVisibility;
}

export interface VersionRow {
  id: string;
  catalogId: string;
  versionNo: number;
  status: GenerationStatus;
  progress: number;
  attempts: number;
  pdfPath: string | null;
  exchangeRateId: string | null;
  errorMessage: string | null;
  generatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  language: LangCode;
  rate: DisplayRate | null;
  snapshot: CatalogSnapshot;
}

export type VersionSummaryRow = Omit<VersionRow, 'snapshot'>;

export interface LibraryRow extends CatalogRow {
  projectCount: number;
  unitCount: number;
  lastVersion: Pick<
    VersionRow,
    'versionNo' | 'status' | 'progress' | 'createdAt' | 'generatedAt'
  > | null;
}

const catalogColumns = {
  id: catalogs.id,
  ownerId: catalogs.ownerId,
  title: catalogs.title,
  clientName: catalogs.clientName,
  language: catalogs.language,
  currencyCode: catalogs.currencyCode,
  areaUnit: catalogs.areaUnit,
  showPrices: catalogs.showPrices,
  showPaymentPlans: catalogs.showPaymentPlans,
  showAmenities: catalogs.showAmenities,
  showDeveloper: catalogs.showDeveloper,
  showBrokerContact: catalogs.showBrokerContact,
  createdAt: catalogs.createdAt,
  updatedAt: catalogs.updatedAt,
};

const itemColumns = {
  id: catalogItems.id,
  catalogId: catalogItems.catalogId,
  projectId: catalogItems.projectId,
  unitId: catalogItems.unitId,
  position: catalogItems.position,
  paymentPlanId: catalogItems.paymentPlanId,
  note: catalogItems.note,
  noteVisibility: catalogItems.noteVisibility,
};

const versionSummaryColumns = {
  id: catalogVersions.id,
  catalogId: catalogVersions.catalogId,
  versionNo: catalogVersions.versionNo,
  status: catalogVersions.status,
  progress: catalogVersions.progress,
  attempts: catalogVersions.attempts,
  pdfPath: catalogVersions.pdfPath,
  exchangeRateId: catalogVersions.exchangeRateId,
  errorMessage: catalogVersions.errorMessage,
  generatedAt: catalogVersions.generatedAt,
  createdAt: catalogVersions.createdAt,
  updatedAt: catalogVersions.updatedAt,
  // What the screens show of the frozen snapshot, without reading all of it.
  language: sql<LangCode>`${catalogVersions.snapshot}->>'language'`,
  rate: sql<DisplayRate | null>`${catalogVersions.snapshot}->'rate'`,
};

/** A catalog of this owner that was not deleted (BR-12). */
const owned = (ownerId: string, catalogId: string) =>
  and(eq(catalogs.id, catalogId), eq(catalogs.ownerId, ownerId), isNull(catalogs.deletedAt));

/** FR-CAT-01 to FR-CAT-07: the catalog area's tables. Every catalog read is scoped to its owner. */
@Injectable()
export class CatalogRepository {
  constructor(@Inject(DATABASE) private readonly db: NodePgDatabase) {}

  transaction<T>(fn: (tx: DatabaseTransaction) => Promise<T>): Promise<T> {
    return this.db.transaction(fn);
  }

  // ---------------------------------------------------------------- catalogs

  async create(values: CatalogValues, tx: DatabaseReader = this.db): Promise<CatalogRow> {
    const [row] = await tx.insert(catalogs).values(values).returning(catalogColumns);
    return row as CatalogRow;
  }

  async findOwned(
    ownerId: string,
    catalogId: string,
    reader: DatabaseReader = this.db,
  ): Promise<CatalogRow | null> {
    const [row] = await reader
      .select(catalogColumns)
      .from(catalogs)
      .where(owned(ownerId, catalogId));
    return row ?? null;
  }

  /** The row FOR UPDATE, so two changes to one catalog's items or versions run one after the other. */
  async lockOwned(
    tx: DatabaseTransaction,
    ownerId: string,
    catalogId: string,
  ): Promise<CatalogRow | null> {
    const [row] = await tx
      .select(catalogColumns)
      .from(catalogs)
      .where(owned(ownerId, catalogId))
      .for('update');
    return row ?? null;
  }

  /** FR-CAT-07: the owner's catalogs, last changed first, with their counts and latest version. */
  async list(
    ownerId: string,
    query: { q?: string | undefined; page: number; pageSize: number },
  ): Promise<{ items: LibraryRow[]; total: number }> {
    const where = and(
      eq(catalogs.ownerId, ownerId),
      isNull(catalogs.deletedAt),
      query.q
        ? or(
            sql`${catalogs.title} ILIKE ${containsPattern(query.q)}`,
            sql`${catalogs.clientName} ILIKE ${containsPattern(query.q)}`,
          )
        : undefined,
    );
    const [counted] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(catalogs)
      .where(where);
    const rows = await this.db
      .select(catalogColumns)
      .from(catalogs)
      .where(where)
      .orderBy(desc(catalogs.updatedAt), asc(catalogs.id))
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize);
    const ids = rows.map((row) => row.id);
    const counts = await this.counts(ids);
    const latest = await this.latestVersions(ids);
    return {
      total: counted?.total ?? 0,
      items: rows.map((row) => ({
        ...row,
        projectCount: counts.get(row.id)?.projects ?? 0,
        unitCount: counts.get(row.id)?.units ?? 0,
        lastVersion: latest.get(row.id) ?? null,
      })),
    };
  }

  async update(
    tx: DatabaseReader,
    catalogId: string,
    changes: CatalogChanges,
    now: Date,
  ): Promise<void> {
    await tx
      .update(catalogs)
      .set({ ...changes, updatedAt: now })
      .where(eq(catalogs.id, catalogId));
  }

  /** FR-CAT-07: a soft delete. Its versions and PDFs stay (BR-11); nobody can open it again. */
  async softDelete(ownerId: string, catalogId: string, now: Date): Promise<boolean> {
    const rows = await this.db
      .update(catalogs)
      .set({ deletedAt: now, updatedAt: now })
      .where(owned(ownerId, catalogId))
      .returning({ id: catalogs.id });
    return rows.length > 0;
  }

  /** Marks the catalog changed, so the library lists it first. */
  touch(tx: DatabaseReader, catalogId: string, now: Date): Promise<void> {
    return this.update(tx, catalogId, {}, now);
  }

  // ---------------------------------------------------------------- items

  async items(catalogId: string, reader: DatabaseReader = this.db): Promise<ItemRow[]> {
    return reader
      .select(itemColumns)
      .from(catalogItems)
      .where(eq(catalogItems.catalogId, catalogId))
      .orderBy(asc(catalogItems.position), asc(catalogItems.createdAt), asc(catalogItems.id));
  }

  async counts(
    catalogIds: readonly string[],
  ): Promise<Map<string, { projects: number; units: number }>> {
    if (catalogIds.length === 0) return new Map();
    const rows = await this.db
      .select({
        catalogId: catalogItems.catalogId,
        projects: sql<number>`count(*) FILTER (WHERE ${catalogItems.unitId} IS NULL)::int`,
        units: sql<number>`count(*) FILTER (WHERE ${catalogItems.unitId} IS NOT NULL)::int`,
      })
      .from(catalogItems)
      .where(inArray(catalogItems.catalogId, [...catalogIds]))
      .groupBy(catalogItems.catalogId);
    return new Map(rows.map(({ catalogId, ...count }) => [catalogId, count]));
  }

  async insertItem(
    tx: DatabaseTransaction,
    values: Omit<ItemRow, 'id' | 'paymentPlanId' | 'note' | 'noteVisibility'> &
      Partial<Pick<ItemRow, 'paymentPlanId' | 'note' | 'noteVisibility'>>,
  ): Promise<ItemRow> {
    const [row] = await tx.insert(catalogItems).values(values).returning(itemColumns);
    return row as ItemRow;
  }

  async updateItem(
    tx: DatabaseTransaction,
    itemId: string,
    changes: Partial<Pick<ItemRow, 'paymentPlanId' | 'note' | 'noteVisibility'>>,
    now: Date,
  ): Promise<void> {
    await tx
      .update(catalogItems)
      .set({ ...changes, updatedAt: now })
      .where(eq(catalogItems.id, itemId));
  }

  async deleteItems(tx: DatabaseTransaction, itemIds: readonly string[]): Promise<void> {
    if (itemIds.length === 0) return;
    await tx.delete(catalogItems).where(inArray(catalogItems.id, [...itemIds]));
  }

  /** Gives each item its index in the list as its position. */
  async setPositions(
    tx: DatabaseTransaction,
    itemIds: readonly string[],
    now: Date,
  ): Promise<void> {
    for (const [position, itemId] of itemIds.entries()) {
      await tx
        .update(catalogItems)
        .set({ position, updatedAt: now })
        .where(eq(catalogItems.id, itemId));
    }
  }

  // ---------------------------------------------------------------- versions

  async versions(
    catalogId: string,
    reader: DatabaseReader = this.db,
  ): Promise<VersionSummaryRow[]> {
    return reader
      .select(versionSummaryColumns)
      .from(catalogVersions)
      .where(eq(catalogVersions.catalogId, catalogId))
      .orderBy(desc(catalogVersions.versionNo));
  }

  async findVersion(
    catalogId: string,
    versionNo: number,
    reader: DatabaseReader = this.db,
  ): Promise<VersionRow | null> {
    const [row] = await reader
      .select({ ...versionSummaryColumns, snapshot: catalogVersions.snapshot })
      .from(catalogVersions)
      .where(
        and(eq(catalogVersions.catalogId, catalogId), eq(catalogVersions.versionNo, versionNo)),
      );
    return (row as VersionRow | undefined) ?? null;
  }

  async lastVersionNo(tx: DatabaseTransaction, catalogId: string): Promise<number> {
    const [row] = await tx
      .select({ max: sql<number | null>`max(${catalogVersions.versionNo})` })
      .from(catalogVersions)
      .where(eq(catalogVersions.catalogId, catalogId));
    return row?.max ?? 0;
  }

  async insertVersion(
    tx: DatabaseTransaction,
    values: {
      catalogId: string;
      versionNo: number;
      snapshot: CatalogSnapshot;
      exchangeRateId: string | null;
      aedPerUnitUsed: string | null;
      requestedBy: string;
    },
  ): Promise<VersionSummaryRow> {
    const { aedPerUnitUsed, ...rest } = values;
    const [row] = await tx
      .insert(catalogVersions)
      .values({ ...rest, sypPerUnitUsed: aedPerUnitUsed })
      .returning(versionSummaryColumns);
    return row as VersionSummaryRow;
  }

  /** The version is set failed with a code, never free text. */
  async markFailed(versionId: string, code: CatalogGenerationError, now: Date): Promise<void> {
    await this.db
      .update(catalogVersions)
      .set({ status: 'failed', errorMessage: code, updatedAt: now })
      .where(eq(catalogVersions.id, versionId));
  }

  /**
   * FR-CAT-05: a retry starts the same version again from its frozen snapshot: only a failed
   * version, or a queued or generating one with no update since stuckBefore (lost), so two retries
   * never start two jobs and a running version is never started twice.
   */
  async requeue(
    tx: DatabaseTransaction,
    versionId: string,
    stuckBefore: Date,
    now: Date,
  ): Promise<boolean> {
    const rows = await tx
      .update(catalogVersions)
      .set({ status: 'queued', progress: 0, errorMessage: null, updatedAt: now })
      .where(
        and(
          eq(catalogVersions.id, versionId),
          or(
            eq(catalogVersions.status, 'failed'),
            and(
              inArray(catalogVersions.status, ['queued', 'generating']),
              lt(catalogVersions.updatedAt, stuckBefore),
            ),
          ),
        ),
      )
      .returning({ id: catalogVersions.id });
    return rows.length > 0;
  }

  private async latestVersions(catalogIds: readonly string[]) {
    const result = new Map<string, NonNullable<LibraryRow['lastVersion']>>();
    if (catalogIds.length === 0) return result;
    const rows = await this.db
      .selectDistinctOn([catalogVersions.catalogId], {
        catalogId: catalogVersions.catalogId,
        versionNo: catalogVersions.versionNo,
        status: catalogVersions.status,
        progress: catalogVersions.progress,
        createdAt: catalogVersions.createdAt,
        generatedAt: catalogVersions.generatedAt,
      })
      .from(catalogVersions)
      .where(inArray(catalogVersions.catalogId, [...catalogIds]))
      .orderBy(catalogVersions.catalogId, desc(catalogVersions.versionNo));
    for (const { catalogId, ...version } of rows) result.set(catalogId, version);
    return result;
  }
}
