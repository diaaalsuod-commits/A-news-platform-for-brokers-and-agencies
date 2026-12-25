import { z } from 'zod';
import { projectStageSchema } from './enums.js';
import { displayRateSchema, moneySchema, projectDisplayQuerySchema } from './project-card.js';

// The AI assistant (docs/plans/ai-assistant.md, section 5): what the language model may answer. It turns a
// question into filters; only for general chat does it write a text, which is checked and labelled (BR-17).

export const assistantIntentValues = ['SEARCH_UNITS', 'PROJECT_INFO', 'DATA_INFO', 'CHAT'] as const;
export const assistantModeValues = ['NEW', 'REFINE'] as const;
export const assistantStageValues = ['UPCOMING', 'UNDER_CONSTRUCTION', 'READY'] as const;
export const assistantSortValues = [
  'PRICE_ASC',
  'PRICE_DESC',
  'AREA_ASC',
  'AREA_DESC',
  'NEWEST',
] as const;
export const assistantClearValues = [
  'place',
  'project',
  'developer',
  'property_type',
  'bedrooms',
  'price',
  'area',
  'stage',
  'handover',
  'sort',
] as const;
export const assistantTopicValues = [
  'HANDOVER',
  'STAGE',
  'PAYMENT_PLAN',
  'DEVELOPER',
  'OWNERSHIP',
  'SERVICE_CHARGE',
  'AMENITIES',
  'PRICES',
  'OTHER',
] as const;
/** DATA_INFO: what may be asked about all projects and units together. */
export const assistantDataTopicValues = [
  'PROJECT_COUNT',
  'UNIT_COUNT',
  'PRICE_RANGE',
  'PROJECT_LIST',
  'DEVELOPER_LIST',
  'PLACE_LIST',
  'CHEAPEST_PLACE',
  'DEAREST_PLACE',
  'OVERVIEW',
] as const;
export type AssistantDataTopic = (typeof assistantDataTopicValues)[number];
export const assistantPriceUnitValues = ['NEW_POUND', 'OLD_POUND', 'UNSPECIFIED'] as const;
/** NOT_SAID: the message names no currency. A word of its own, because models filled a null with SYP. */
export const assistantCurrencyValues = [
  'SYP',
  'EUR',
  'AED',
  'SAR',
  'TRY',
  'OTHER',
  'NOT_SAID',
] as const;

/** 6 bedrooms means 6 or more. */
export const ASSISTANT_BEDROOMS_MAX = 6;

/**
 * The model's answer. The codes of the property types come from the reference data when the request is
 * made, so the schema is built for them. A null filter and a missing one mean the same: not named.
 */
export function assistantModelOutputSchema(propertyTypeCodes: readonly [string, ...string[]]) {
  const text = (max: number) => z.string().max(max).nullable().optional();
  const whole = (min: number, max?: number) => {
    const number = z.number().int().min(min);
    return (max === undefined ? number : number.max(max)).nullable().optional();
  };
  return z.strictObject({
    intent: z.enum(assistantIntentValues),
    mode: z.enum(assistantModeValues),
    set: z.strictObject({
      places: z.array(z.string().max(80)).max(10).nullable().optional(),
      project_text: text(120),
      developer_text: text(120),
      property_type: z.enum(propertyTypeCodes).nullable().optional(),
      bedrooms_min: whole(0, ASSISTANT_BEDROOMS_MAX),
      bedrooms_max: whole(0, ASSISTANT_BEDROOMS_MAX),
      price_min: whole(0),
      price_max: whole(0),
      area_min_m2: whole(0),
      area_max_m2: whole(0),
      stage: z.enum(assistantStageValues).nullable().optional(),
      handover_from_year: whole(2026, 2100),
      handover_from_quarter: whole(1, 4),
      handover_to_year: whole(2026, 2100),
      handover_to_quarter: whole(1, 4),
      sort: z.enum(assistantSortValues).nullable().optional(),
    }),
    clear: z.array(z.enum(assistantClearValues)),
    topic: z.enum([...assistantTopicValues, ...assistantDataTopicValues]).nullable(),
    price_unit: z.enum(assistantPriceUnitValues),
    price_currency: z.enum(assistantCurrencyValues),
    /** Wishes that no filter has, in the broker's own words: accepted only when the message has them. */
    not_stored: z.array(z.string().max(80)).max(10).nullable().optional(),
    /** CHAT only: the model's own words. */
    reply: text(4_000),
  });
}
export type AssistantModelOutput = z.infer<ReturnType<typeof assistantModelOutputSchema>>;

/**
 * The same schema as JSON Schema, for the provider's structured output. A nullable text or number is
 * written {"type": ["string", "null"]}, the form the provider documents; zod writes an anyOf.
 */
export function assistantModelOutputJsonSchema(
  propertyTypeCodes: readonly [string, ...string[]],
): Record<string, unknown> {
  const { $schema: _dialect, ...schema } = z.toJSONSchema(
    assistantModelOutputSchema(propertyTypeCodes),
    {
      override: ({ jsonSchema }) => {
        // zod gives every integer without a maximum the largest safe one, which says nothing.
        if (jsonSchema.maximum === Number.MAX_SAFE_INTEGER) delete jsonSchema.maximum;
        const [value, none, ...more] = jsonSchema.anyOf ?? [];
        if (!value || none?.type !== 'null' || more.length > 0 || value.enum) return;
        if (typeof value.type !== 'string') return;
        delete jsonSchema.anyOf;
        Object.assign(jsonSchema, value, { type: [value.type, 'null'] });
      },
    },
  );
  return schema;
}

/* ------------------------------------------------------------------ POST /assistant/messages */

export const ASSISTANT_MESSAGE_MAX = 300;
export const ASSISTANT_ITEMS_MAX = 5;

/**
 * A message, or the choice of one option of the last question (FR-AIA-05): never both. The currency is
 * the user's display currency (FR-LOC-01), as in the project card.
 */
export const assistantMessageRequestSchema = z
  .strictObject({
    conversationId: z.uuid().optional(),
    message: z.string().trim().min(1).max(ASSISTANT_MESSAGE_MAX).optional(),
    choiceId: z.string().min(1).max(40).optional(),
    currency: projectDisplayQuerySchema.shape.currency,
  })
  .refine(({ message, choiceId }) => (message === undefined) !== (choiceId === undefined), {
    path: ['message'],
    message: 'message_or_choice',
  });
export type AssistantMessageRequest = z.infer<typeof assistantMessageRequestSchema>;

export const assistantKindValues = [
  'RESULTS',
  'ALTERNATIVES',
  'NO_RESULTS',
  'PROJECT_INFO',
  'DATA_INFO',
  'CLARIFY',
  'CHAT',
  'UNAVAILABLE',
] as const;
export type AssistantKind = (typeof assistantKindValues)[number];

const named = { id: z.uuid(), name: z.string() };

/** FR-AIA-01: an available unit of a published project. No sales contact is ever here (FR-AIA-05). */
export const assistantItemSchema = z.object({
  unitId: z.uuid(),
  unitNumber: z.string(),
  project: z.object({
    ...named,
    stage: projectStageSchema,
    /** BR-06 */
    preliminary: z.boolean(),
  }),
  district: z.object(named),
  propertyType: z.object(named),
  layout: z.object(named),
  /** The internal area in m² (BR-04). */
  size: z.string(),
  price: moneySchema,
  /** BR-07: the Syria day of the project's last verification. */
  lastVerifiedOn: z.iso.date(),
  stale: z.boolean(),
});
export type AssistantItem = z.infer<typeof assistantItemSchema>;

/**
 * "Show on map": the listed units as the map's filters find them, so alternatives have their own prices and
 * districts. The amounts are in the display currency, the maximum rounded up and the minimum down.
 */
export const assistantMapSchema = z.object({
  /** Each governorate with its districts; none of them means all. Empty when no place was named. */
  locations: z.array(z.object({ governorateId: z.uuid(), districtIds: z.array(z.uuid()) })),
  /** Where the map goes and how many degrees it has to show; null when no place was named. */
  view: z.object({ lng: z.number(), lat: z.number(), span: z.number().positive() }).nullable(),
  developerId: z.uuid().nullable(),
  currency: z.string().length(3),
  priceMin: z.string().nullable(),
  priceMax: z.string().nullable(),
  handoverFrom: z.string().nullable(),
  handoverTo: z.string().nullable(),
  stages: z.array(projectStageSchema),
  propertyTypeIds: z.array(z.uuid()),
  layoutIds: z.array(z.uuid()),
  sizeMin: z.string().nullable(),
  sizeMax: z.string().nullable(),
});
export type AssistantMap = z.infer<typeof assistantMapSchema>;

/** Nothing matches: no price. Otherwise the lowest and the highest price of an available unit. */
const priceRangeSchema = z.object({ min: moneySchema, max: moneySchema }).nullable();

/** DATA_INFO: the figures of an answer about all projects and units, only published and available ones. */
export const assistantDataSchema = z.object({
  places: z.array(
    z.object({
      ...named,
      projects: z.number().int().min(0),
      units: z.number().int().min(0),
      price: priceRangeSchema,
    }),
  ),
  projects: z.array(
    z.object({
      ...named,
      district: z.string(),
      units: z.number().int().min(0),
      from: moneySchema.nullable(),
    }),
  ),
  developers: z.array(z.object({ ...named, projects: z.number().int().min(0) })),
});
export type AssistantData = z.infer<typeof assistantDataSchema>;

/**
 * BR-17: displayText and speechText are written by the API from its own data. Numbers inside them are
 * isolated with Unicode marks, the text form of <bdi>. The units of an answer are in `items` only.
 */
export const assistantResponseSchema = z.object({
  conversationId: z.uuid(),
  kind: z.enum(assistantKindValues),
  displayText: z.string(),
  speechText: z.string(),
  /** How the question was read, and what of it could not be used. */
  notes: z.array(z.string()),
  items: z.array(assistantItemSchema).max(ASSISTANT_ITEMS_MAX),
  /** CHAT: the model's own words, checked. The panel says that they are not REIH data (BR-17). */
  general: z.boolean(),
  /** How many units match, of which `items` are the first. */
  total: z.number().int().min(0),
  /** CLARIFY: what the broker may choose; empty when only a new message can answer. */
  options: z.array(z.object({ id: z.string(), name: z.string() })),
  /** The project the answer is about, for the link to its card. */
  project: z.object(named).nullable(),
  /** Null without units, and for the units of one project: the map has no filter for a project. */
  map: assistantMapSchema.nullable(),
  data: assistantDataSchema.nullable(),
  rate: displayRateSchema.nullable(),
});
export type AssistantResponse = z.infer<typeof assistantResponseSchema>;
