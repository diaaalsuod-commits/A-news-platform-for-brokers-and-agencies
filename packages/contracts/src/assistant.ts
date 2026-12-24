import { z } from 'zod';

// The AI assistant (docs/plans/ai-assistant.md, section 5): what the language model may answer. The model
// only turns a question into filters; its text is never shown to anyone.

export const assistantIntentValues = ['SEARCH_UNITS', 'PROJECT_INFO', 'OUT_OF_SCOPE'] as const;
export const assistantModeValues = ['NEW', 'REFINE'] as const;
export const assistantStageValues = ['UPCOMING', 'UNDER_CONSTRUCTION', 'READY'] as const;
export const assistantSortValues = ['PRICE_ASC', 'PRICE_DESC', 'NEWEST'] as const;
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
      place_text: text(80),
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
    topic: z.enum(assistantTopicValues).nullable(),
    price_unit: z.enum(assistantPriceUnitValues),
    price_currency: z.enum(assistantCurrencyValues),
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
