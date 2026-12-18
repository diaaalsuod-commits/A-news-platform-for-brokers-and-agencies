import { z } from 'zod';
import {
  areaUnitSchema,
  mediaTypeSchema,
  milestoneTimingSchema,
  ownershipTypeSchema,
  projectStageSchema,
  unitStatusSchema,
} from './enums.js';
import { listResponseSchema, pageQuerySchema } from './lists.js';
import { MARKET } from './market.js';

// Project card and units (SRS 4.5, 4.6): what the Broker and the Agency Admin read about one
// published project, under /api/v1/projects. Names and texts are in the caller's language, or in
// the other one when it is missing (FR-LOC-03). No schema here has a place for a sales contact's
// phone, WhatsApp or email: those leave the API only from the reveal (FR-CNT-01).

const named = { id: z.uuid(), name: z.string() };

/**
 * FR-LOC-01, FR-LOC-02: the display currency and area unit. A currency that is not enabled, or has
 * no rate, gives AED prices only.
 */
const displayFields = {
  currency: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{3}$/)
    .transform((value) => value.toUpperCase())
    .default(MARKET.baseCurrency),
  areaUnit: areaUnitSchema.default('sqm'),
};

/** GET /projects/:id and GET /projects/:id/units/:unitId. */
export const projectDisplayQuerySchema = z.object(displayFields);
export type ProjectDisplayQuery = z.infer<typeof projectDisplayQuerySchema>;

/**
 * BR-03: a price is its AED amount, with the converted one next to it when the display currency has
 * a rate. The AED amount is required, so a converted amount never travels alone.
 */
export const moneySchema = z.object({
  syp: z.string(),
  converted: z.object({ currency: z.string().length(3), amount: z.string() }).nullable(),
});
export type Money = z.infer<typeof moneySchema>;

export const moneyRangeSchema = z.object({ min: moneySchema, max: moneySchema });
export type MoneyRange = z.infer<typeof moneyRangeSchema>;

/** FR-LOC-01: the rate behind every converted amount of the response, with its UAE day. */
export const displayRateSchema = z.object({
  currency: z.string().length(3),
  sypPerUnit: z.string(),
  effectiveDate: z.iso.date(),
});
export type DisplayRate = z.infer<typeof displayRateSchema>;

/** How the amounts of a response are shown: areas are in areaUnit, per-area prices per areaUnit. */
const displayed = { areaUnit: areaUnitSchema, rate: displayRateSchema.nullable() };

/** FR-PRJ-09, BR-06: an upcoming project is preliminary, with its expected launch date. */
const stageFields = {
  stage: projectStageSchema,
  isPreliminary: z.boolean(),
  expectedLaunchDate: z.iso.date().nullable(),
};

const layoutRefSchema = z.object({ ...named, bedrooms: z.number().int() });

/** FR-UNT-01: a layout's units. The lowest price is of its available units only. */
export const unitGroupSchema = z.object({
  layout: layoutRefSchema,
  availableUnits: z.number().int().min(0),
  totalUnits: z.number().int().min(0),
  lowestPrice: moneySchema.nullable(),
});
export type UnitGroup = z.infer<typeof unitGroupSchema>;

/** FR-PRJ-04: an amenity category with the project's amenities in it. */
export const amenityGroupSchema = z.object({
  ...named,
  amenities: z.array(z.object({ ...named, icon: z.string().nullable() })),
});
export type AmenityGroup = z.infer<typeof amenityGroupSchema>;

/** FR-PRJ-05: a payment plan. Its name is shown as typed; percentages are decimal strings. */
export const cardPaymentPlanSchema = z.object({
  ...named,
  isDefault: z.boolean(),
  milestones: z.array(
    z.object({
      seq: z.number().int().min(1),
      label: z.string(),
      percentage: z.string(),
      timing: milestoneTimingSchema,
      dueDate: z.iso.date().nullable(),
      constructionPct: z.number().int().nullable(),
      monthsAfterHandover: z.number().int().nullable(),
    }),
  ),
});
export type CardPaymentPlan = z.infer<typeof cardPaymentPlanSchema>;

/** A licensed image (BR-14). url is a signed link that works for a few minutes (SRS 3.2). */
export const cardImageSchema = z.object({ id: z.uuid(), title: z.string(), url: z.string() });
export type CardImage = z.infer<typeof cardImageSchema>;

/** FR-PRJ-06: a licensed file (BR-14) to view (url) or to download (downloadUrl). */
export const cardDocumentSchema = z.object({
  id: z.uuid(),
  type: mediaTypeSchema,
  title: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int(),
  url: z.string(),
  downloadUrl: z.string(),
});
export type CardDocument = z.infer<typeof cardDocumentSchema>;

/** FR-PRJ-07: a sales manager before a reveal: no number and no email (FR-CNT-01). */
export const cardSellerContactSchema = z.object({
  id: z.uuid(),
  fullName: z.string(),
  title: z.string().nullable(),
  languages: z.array(z.string()),
});
export type CardSellerContact = z.infer<typeof cardSellerContactSchema>;

/** GET /projects/:id: the whole project card (FR-PRJ-01 to FR-PRJ-07, FR-PRJ-09, FR-UNT-01). */
export const projectCardSchema = z.object({
  ...named,
  description: z.string().nullable(),
  developer: z.object(named),
  community: z.object(named),
  ...stageFields,
  /** FR-PRJ-03, BR-07: the UAE day and source of the last verification. */
  verification: z.object({
    date: z.iso.date(),
    source: z.string(),
    isStale: z.boolean(),
    thresholdDays: z.number().int(),
  }),
  /** FR-PRJ-02. Price ranges are of available units only; null when there is none. */
  information: z.object({
    expectedHandover: z
      .object({ quarter: z.number().int().min(1).max(4), year: z.number().int() })
      .nullable(),
    actualHandoverDate: z.iso.date().nullable(),
    ownershipType: ownershipTypeSchema,
    leaseTermYears: z.number().int().nullable(),
    propertyTypes: z.array(z.object(named)),
    priceRange: moneyRangeSchema.nullable(),
    pricePerAreaRange: moneyRangeSchema.nullable(),
    availableUnits: z.number().int().min(0),
    totalUnits: z.number().int().min(0),
    /** Per areaUnit; null when it is not known. */
    serviceCharge: moneySchema.nullable(),
  }),
  gallery: z.array(cardImageSchema),
  unitGroups: z.array(unitGroupSchema),
  amenityGroups: z.array(amenityGroupSchema),
  paymentPlans: z.array(cardPaymentPlanSchema),
  documents: z.array(cardDocumentSchema),
  seller: z.object({
    developer: z.object({ ...named, logoUrl: z.string().nullable() }),
    contacts: z.array(cardSellerContactSchema),
  }),
  ...displayed,
});
export type ProjectCard = z.infer<typeof projectCardSchema>;

export const projectUnitSortValues = ['floor', 'price', 'size', 'layout'] as const;

/**
 * FR-UNT-03: every status unless one is given. Units with no value for the sort (no floor, no
 * price, or on request) come last in both directions; ties by unit number.
 */
export const projectUnitsQuerySchema = pageQuerySchema.extend({
  status: unitStatusSchema.optional(),
  layoutId: z.uuid().optional(),
  sort: z.enum(projectUnitSortValues).default('floor'),
  order: z.enum(['asc', 'desc']).default('asc'),
  ...displayFields,
});
export type ProjectUnitsQuery = z.infer<typeof projectUnitsQuerySchema>;

/**
 * FR-UNT-02: a unit of the units list. price is null for a unit on request, whatever is recorded
 * for it, and so is its price per area.
 */
export const projectUnitSchema = z.object({
  id: z.uuid(),
  unitNumber: z.string(),
  propertyType: z.object(named),
  layout: layoutRefSchema,
  /** The internal area. */
  size: z.string(),
  floorLabel: z.string().nullable(),
  view: z.string().nullable(),
  price: moneySchema.nullable(),
  pricePerArea: moneySchema.nullable(),
  status: unitStatusSchema,
  tags: z.array(z.object(named)),
});
export type ProjectUnit = z.infer<typeof projectUnitSchema>;

/** BR-06: the unit screens show the project's name and its Preliminary label. */
const unitProjectSchema = z.object({ ...named, ...stageFields });

/** GET /projects/:id/units */
export const projectUnitListResponseSchema = listResponseSchema(projectUnitSchema).extend({
  project: unitProjectSchema,
  ...displayed,
});
export type ProjectUnitListResponse = z.infer<typeof projectUnitListResponseSchema>;

/** GET /projects/:id/units/:unitId: the unit card (FR-UNT-02). */
export const projectUnitCardSchema = projectUnitSchema.extend({
  totalArea: z.string().nullable(),
  bathrooms: z.number().int().nullable(),
  unitLevel: z.object(named).nullable(),
  furnishingType: z.object(named).nullable(),
  floorPlan: cardDocumentSchema.nullable(),
  /** The project's first image. */
  image: cardImageSchema.nullable(),
  project: unitProjectSchema,
  ...displayed,
});
export type ProjectUnitCard = z.infer<typeof projectUnitCardSchema>;
