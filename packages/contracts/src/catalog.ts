import { z } from 'zod';
import {
  areaUnitSchema,
  generationStatusSchema,
  langCodeSchema,
  milestoneTimingSchema,
  noteVisibilitySchema,
  ownershipTypeSchema,
  projectStageSchema,
  unitStatusSchema,
} from './enums.js';
import { listResponseSchema, pageQuerySchema } from './lists.js';
import { displayRateSchema, moneySchema } from './project-card.js';

// Catalogs (SRS 4.8, UC-03): a broker's own catalogs under /api/v1/catalogs, private to their
// owner (BR-12), and the frozen snapshot a PDF is drawn from (FR-CAT-06, BR-11).

const isoDateTime = z.iso.datetime();
const title = z.string().trim().min(1).max(200);
const clientName = z.string().trim().min(1).max(150);
const note = z.string().trim().min(1).max(1000);
const currencyCode = z
  .string()
  .trim()
  .regex(/^[A-Za-z]{3}$/)
  .transform((value) => value.toUpperCase());

// ---------------------------------------------------------------- settings (FR-CAT-03)

export const catalogSettingsSchema = z.object({
  language: langCodeSchema,
  currency: z.string().length(3),
  areaUnit: areaUnitSchema,
  showPrices: z.boolean(),
  showPaymentPlans: z.boolean(),
  showAmenities: z.boolean(),
  showDeveloper: z.boolean(),
  showBrokerContact: z.boolean(),
});
export type CatalogSettings = z.infer<typeof catalogSettingsSchema>;

// ---------------------------------------------------------------- requests

/** POST /catalogs (FR-CAT-01). The settings start from the broker's preferences. */
export const createCatalogRequestSchema = z
  .object({ title, clientName: clientName.nullable().optional() })
  .strict();
export type CreateCatalogRequest = z.infer<typeof createCatalogRequestSchema>;

/** PATCH /catalogs/:id: rename (FR-CAT-07) and settings (FR-CAT-03). At least one field. */
export const updateCatalogRequestSchema = z
  .object({
    title: title.optional(),
    clientName: clientName.nullable().optional(),
    language: langCodeSchema.optional(),
    currency: currencyCode.optional(),
    areaUnit: areaUnitSchema.optional(),
    showPrices: z.boolean().optional(),
    showPaymentPlans: z.boolean().optional(),
    showAmenities: z.boolean().optional(),
    showDeveloper: z.boolean().optional(),
    showBrokerContact: z.boolean().optional(),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: 'empty' });
export type UpdateCatalogRequest = z.infer<typeof updateCatalogRequestSchema>;

/** POST /catalogs/:id/duplicate (FR-CAT-07): the copy keeps the title unless one is given. */
export const duplicateCatalogRequestSchema = z.object({ title: title.optional() }).strict();
export type DuplicateCatalogRequest = z.infer<typeof duplicateCatalogRequestSchema>;

/** GET /catalogs (FR-CAT-07): q searches the title and the client name. */
export const catalogListQuerySchema = pageQuerySchema.extend({
  q: z.string().trim().max(200).optional(),
});
export type CatalogListQuery = z.infer<typeof catalogListQuerySchema>;

/** POST /catalogs/:id/items (FR-CAT-01, FR-PRJ-08, FR-UNT-04). */
export const addCatalogItemRequestSchema = z
  .object({ projectId: z.uuid(), unitId: z.uuid().optional() })
  .strict();
export type AddCatalogItemRequest = z.infer<typeof addCatalogItemRequestSchema>;

/**
 * PATCH /catalogs/:id/items/:itemId (FR-CAT-02): the payment plan shown (a project item only; null
 * is the project's default), the note and who it is for.
 */
export const updateCatalogItemRequestSchema = z
  .object({
    paymentPlanId: z.uuid().nullable().optional(),
    note: note.nullable().optional(),
    noteVisibility: noteVisibilitySchema.optional(),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: 'empty' });
export type UpdateCatalogItemRequest = z.infer<typeof updateCatalogItemRequestSchema>;

/**
 * PUT /catalogs/:id/items/order (FR-CAT-02): the new order of one level, every item of it once.
 * projectItemId null orders the projects; a project item's id orders its units.
 */
export const reorderCatalogItemsRequestSchema = z
  .object({ projectItemId: z.uuid().nullable(), itemIds: z.array(z.uuid()).min(1).max(1000) })
  .strict();
export type ReorderCatalogItemsRequest = z.infer<typeof reorderCatalogItemsRequestSchema>;

// ---------------------------------------------------------------- versions (FR-CAT-05, FR-CAT-06)

/** Why a generation failed; the screens show a message for each. Never free text. */
export const catalogGenerationErrorValues = [
  'QUEUE_UNAVAILABLE',
  'SNAPSHOT_INVALID',
  'MAP_UNAVAILABLE',
  'FILE_MISSING',
  'RENDER_TIMEOUT',
  'RENDER_FAILED',
  'STALLED',
] as const;
export const catalogGenerationErrorSchema = z.enum(catalogGenerationErrorValues);
export type CatalogGenerationError = z.infer<typeof catalogGenerationErrorSchema>;

export const catalogVersionSchema = z.object({
  versionNo: z.number().int().min(1),
  status: generationStatusSchema,
  progress: z.number().int().min(0).max(100),
  errorCode: catalogGenerationErrorSchema.nullable(),
  requestedAt: isoDateTime,
  generatedAt: isoDateTime.nullable(),
  language: langCodeSchema,
  /** FR-ADM-05: the rate this version used, null for SYP. */
  rate: displayRateSchema.nullable(),
  /** A signed link (SRS 3.2) while the version is ready, else null. */
  downloadUrl: z.string().nullable(),
  canRetry: z.boolean(),
});
export type CatalogVersion = z.infer<typeof catalogVersionSchema>;

// ---------------------------------------------------------------- library (FR-CAT-07)

export const catalogSummarySchema = z.object({
  id: z.uuid(),
  title: z.string(),
  clientName: z.string().nullable(),
  projectCount: z.number().int().min(0),
  unitCount: z.number().int().min(0),
  lastVersion: catalogVersionSchema
    .pick({ versionNo: true, status: true, progress: true, requestedAt: true, generatedAt: true })
    .nullable(),
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
});
export type CatalogSummary = z.infer<typeof catalogSummarySchema>;

export const catalogListResponseSchema = listResponseSchema(catalogSummarySchema);
export type CatalogListResponse = z.infer<typeof catalogListResponseSchema>;

// ---------------------------------------------------------------- builder (FR-CAT-01 to FR-CAT-06)

const itemNote = {
  note: z.string().nullable(),
  noteVisibility: noteVisibilitySchema,
};

/** A unit item. Its details are null when its project is no longer published. */
export const catalogUnitItemSchema = z.object({
  itemId: z.uuid(),
  unitId: z.uuid(),
  unitNumber: z.string(),
  details: z
    .object({
      layout: z.string(),
      size: z.string(),
      view: z.string().nullable(),
      status: unitStatusSchema,
      price: moneySchema.nullable(),
    })
    .nullable(),
  ...itemNote,
});
export type CatalogUnitItem = z.infer<typeof catalogUnitItemSchema>;

/**
 * A project and its units, in the catalog's order. orphaned: the project is no longer published, so
 * it is left out of new versions (FR-CAT-04); its details are then null.
 */
export const catalogProjectItemSchema = z.object({
  itemId: z.uuid(),
  projectId: z.uuid(),
  name: z.string(),
  orphaned: z.boolean(),
  details: z
    .object({
      developer: z.string(),
      community: z.string(),
      stage: projectStageSchema,
      isPreliminary: z.boolean(),
      expectedLaunchDate: z.iso.date().nullable(),
      expectedHandover: z
        .object({ quarter: z.number().int().min(1).max(4), year: z.number().int() })
        .nullable(),
      paymentPlans: z.array(z.object({ id: z.uuid(), name: z.string(), isDefault: z.boolean() })),
    })
    .nullable(),
  /** The plan the broker chose; null shows the project's default plan. */
  paymentPlanId: z.uuid().nullable(),
  ...itemNote,
  units: z.array(catalogUnitItemSchema),
});
export type CatalogProjectItem = z.infer<typeof catalogProjectItemSchema>;

/** GET /catalogs/:id. Prices follow the catalog's currency and area unit (BR-03, BR-04). */
export const catalogDetailSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  clientName: z.string().nullable(),
  settings: catalogSettingsSchema,
  projectCount: z.number().int().min(0),
  unitCount: z.number().int().min(0),
  projects: z.array(catalogProjectItemSchema),
  areaUnit: areaUnitSchema,
  rate: displayRateSchema.nullable(),
  /** Newest first. */
  versions: z.array(catalogVersionSchema),
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
});
export type CatalogDetail = z.infer<typeof catalogDetailSchema>;

/** POST /catalogs/:id/items: the item added, and the catalog's counter (FR-CAT-01). */
export const catalogItemAddedSchema = z.object({
  itemId: z.uuid(),
  projectItemId: z.uuid(),
  projectCount: z.number().int().min(0),
  unitCount: z.number().int().min(0),
});
export type CatalogItemAdded = z.infer<typeof catalogItemAddedSchema>;

// ---------------------------------------------------------------- snapshot (FR-CAT-06, BR-11)

/**
 * Everything one PDF shows, frozen when the broker asked for it. The PDF worker draws only from
 * this, never from live tables. It holds only what is printed: an internal note, a hidden section
 * (FR-CAT-03) and a project that is no longer published (FR-CAT-04) never enter it. Texts are in
 * the catalog's language (FR-LOC-03); amounts are exact decimal strings worked out by the API, so
 * the worker only formats them. Keys name stored files (FILES_DIR). Version 2 (Phase S, D-04): the
 * money keys are named after the base currency (syp, sypPerUnit); a version 1 snapshot is refused.
 */
export const catalogSnapshotSchema = z.object({
  schemaVersion: z.literal(2),
  catalog: z.object({
    id: z.uuid(),
    title: z.string(),
    clientName: z.string().nullable(),
    versionNo: z.number().int().min(1),
  }),
  requestedAt: isoDateTime,
  language: langCodeSchema,
  areaUnit: areaUnitSchema,
  /** FR-ADM-05: the rate used, with its UAE day; null for SYP. */
  rate: displayRateSchema.nullable(),
  show: z.object({
    prices: z.boolean(),
    paymentPlans: z.boolean(),
    amenities: z.boolean(),
    developer: z.boolean(),
    brokerContact: z.boolean(),
  }),
  agency: z.object({
    name: z.string(),
    marketingName: z.string(),
    primaryColor: z.string(),
    secondaryColor: z.string(),
    phone: z.string().nullable(),
    email: z.string().nullable(),
    website: z.string().nullable(),
    address: z.string().nullable(),
    orn: z.string().nullable(),
    logoKey: z.string().nullable(),
  }),
  /** Null when the broker's contact details are hidden. */
  broker: z
    .object({
      fullName: z.string(),
      jobTitle: z.string().nullable(),
      mobile: z.string().nullable(),
      whatsapp: z.string().nullable(),
      email: z.string(),
      brn: z.string().nullable(),
      photoKey: z.string().nullable(),
    })
    .nullable(),
  projects: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      description: z.string().nullable(),
      /** Null when the developer's name is hidden. */
      developer: z.object({ name: z.string(), logoKey: z.string().nullable() }).nullable(),
      community: z.string(),
      location: z.object({ lng: z.number(), lat: z.number() }),
      stage: projectStageSchema,
      /** BR-06, FR-PRJ-09. */
      isPreliminary: z.boolean(),
      expectedLaunchDate: z.iso.date().nullable(),
      expectedHandover: z
        .object({ quarter: z.number().int().min(1).max(4), year: z.number().int() })
        .nullable(),
      ownershipType: ownershipTypeSchema,
      leaseTermYears: z.number().int().nullable(),
      /** Per areaUnit; null when unknown or when prices are hidden. */
      serviceCharge: moneySchema.nullable(),
      /** BR-07: the UAE day and source of the last verification, for the disclaimer. */
      verification: z.object({ date: z.iso.date(), source: z.string() }),
      images: z.array(z.object({ key: z.string(), title: z.string() })).max(3),
      /** Null when payment plans are hidden or the project has none. */
      paymentPlan: z
        .object({
          name: z.string(),
          milestones: z.array(
            z.object({
              label: z.string(),
              percentage: z.string(),
              timing: milestoneTimingSchema,
              dueDate: z.iso.date().nullable(),
              constructionPct: z.number().int().nullable(),
              monthsAfterHandover: z.number().int().nullable(),
            }),
          ),
          /** BR-02: the amounts for one priced unit of the project, display only; null without. */
          forUnit: z
            .object({
              unitNumber: z.string(),
              amounts: z.array(moneySchema),
              total: moneySchema,
            })
            .nullable(),
        })
        .nullable(),
      /** Null when amenities are hidden. */
      amenities: z
        .array(
          z.object({
            name: z.string(),
            items: z.array(z.object({ name: z.string(), icon: z.string().nullable() })),
          }),
        )
        .nullable(),
      /** A note marked for the client; an internal note never enters the snapshot. */
      note: z.string().nullable(),
      units: z.array(
        z.object({
          id: z.uuid(),
          unitNumber: z.string(),
          propertyType: z.string(),
          layout: z.string(),
          bedrooms: z.number().int(),
          size: z.string(),
          floorLabel: z.string().nullable(),
          view: z.string().nullable(),
          status: unitStatusSchema,
          /** Null when prices are hidden or the unit is on request. */
          price: moneySchema.nullable(),
          pricePerArea: moneySchema.nullable(),
          note: z.string().nullable(),
        }),
      ),
    }),
  ),
  /** Every stored file the PDF uses: what a cleanup must keep while the version can still run. */
  fileKeys: z.array(z.string()),
});
export type CatalogSnapshot = z.infer<typeof catalogSnapshotSchema>;
