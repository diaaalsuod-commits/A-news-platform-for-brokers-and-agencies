import {
  areaSqmSchema,
  createUnitRequestSchema,
  priceAedSchema,
  type Unit,
  UNIT_BATHROOMS_MAX,
  UNIT_FLOOR_LABEL_MAX,
  UNIT_TAGS_MAX,
  UNIT_VIEW_MAX,
  type UnitStatus,
  unitStatusSchema,
  type UpdateUnitRequest,
} from '@reih/contracts';
import { z } from 'zod';
import { toHundredths } from '../../utils/decimal';

/*
 * The Units tab (FR-DAT-08, FR-DAT-09) without React: the create and edit form, the inline price,
 * and what a PATCH sends. Prices and areas stay decimal strings (CLAUDE.md, Data rules); the API
 * checks every rule again.
 */

/** An empty select or field means "not set": null, which the API reads as "clear it". */
const blankToNull = <T extends z.ZodType>(schema: T) =>
  z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
    schema.nullable(),
  );

/** An empty required select is "not chosen", so the message reads "required". */
const requiredChoice = z.preprocess((value) => (value === '' ? undefined : value), z.uuid());

/** A whole number typed as text; anything else stays text, so the number check refuses it. */
const wholeNumber = (max: number) =>
  z.preprocess((value) => {
    if (typeof value !== 'string') return value;
    const text = value.trim();
    if (text === '') return null;
    return /^\d+$/.test(text) ? Number(text) : text;
  }, z.number().int().min(0).max(max).nullable());

/**
 * FR-DAT-08: the create and edit dialog. Its output has every field of a new unit (empty optional
 * ones as null), which is the body of POST …/units; unitChanges cuts it down for a PATCH.
 */
export const unitFormSchema = z
  .object({
    unitNumber: createUnitRequestSchema.shape.unitNumber,
    propertyTypeId: requiredChoice,
    layoutId: requiredChoice,
    unitLevelId: blankToNull(z.uuid()),
    furnishingTypeId: blankToNull(z.uuid()),
    bathrooms: wholeNumber(UNIT_BATHROOMS_MAX),
    internalAreaSqm: areaSqmSchema,
    totalAreaSqm: blankToNull(areaSqmSchema),
    floorLabel: blankToNull(z.string().trim().max(UNIT_FLOOR_LABEL_MAX)),
    view: blankToNull(z.string().trim().max(UNIT_VIEW_MAX)),
    priceAed: blankToNull(priceAedSchema),
    status: unitStatusSchema,
    tagIds: z.array(z.uuid()).max(UNIT_TAGS_MAX),
    floorPlanMediaId: blankToNull(z.uuid()),
  })
  .superRefine((unit, ctx) => {
    // The API's price rules (docs/decisions.md 2026-11-14, Q4), for a quick message: required unless
    // the status is on_request, and greater than 0. "Cannot be removed once set" needs the stored
    // price, so the API's cannot_clear lands on the field instead.
    if (unit.priceAed === null && unit.status !== 'on_request') {
      ctx.addIssue({ code: 'custom', path: ['priceAed'], message: 'validation.priceRequired' });
    } else if (unit.priceAed !== null && !isPositivePrice(unit.priceAed)) {
      ctx.addIssue({
        code: 'custom',
        path: ['priceAed'],
        message: 'validation.server.out_of_range',
      });
    }
  });
export type UnitFormValues = z.output<typeof unitFormSchema>;

/** The form as text: a unit's values, or empty ones (status available) for a new unit. */
export function unitDefaults(unit?: Unit) {
  return {
    unitNumber: unit?.unitNumber ?? '',
    propertyTypeId: unit?.propertyTypeId ?? '',
    layoutId: unit?.layoutId ?? '',
    unitLevelId: unit?.unitLevelId ?? '',
    furnishingTypeId: unit?.furnishingTypeId ?? '',
    bathrooms:
      unit?.bathrooms === null || unit?.bathrooms === undefined ? '' : String(unit.bathrooms),
    internalAreaSqm: unit?.internalAreaSqm ?? '',
    totalAreaSqm: unit?.totalAreaSqm ?? '',
    floorLabel: unit?.floorLabel ?? '',
    view: unit?.view ?? '',
    priceAed: unit?.priceAed ?? '',
    status: (unit?.status ?? 'available') as UnitStatus,
    tagIds: unit?.tagIds ?? [],
    floorPlanMediaId: unit?.floorPlanMediaId ?? '',
  };
}

/** A price is greater than 0 (FR-DAT-08, UC-05.9). */
function isPositivePrice(text: string): boolean {
  return (toHundredths(text) ?? 0) > 0;
}

/** Two decimal strings with the same value ("1250000" and "1250000.00") are the same. */
function sameDecimal(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return a === b;
  const left = toHundredths(a);
  const right = toHundredths(b);
  return left !== null && right !== null ? left === right : a === b;
}

const DECIMAL_FIELDS = new Set(['internalAreaSqm', 'totalAreaSqm', 'priceAed']);

/**
 * The PATCH body of an edit: only the fields whose value changed, so an unchanged price or status
 * never reaches the history trigger and a deactivated value already on the unit is not sent again.
 */
export function unitChanges(before: Unit, values: UnitFormValues): UpdateUnitRequest {
  const changes: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values) as [keyof UnitFormValues, unknown][]) {
    const old = before[key];
    let same: boolean;
    if (key === 'tagIds') {
      const next = value as string[];
      const stored = before.tagIds;
      same = next.length === stored.length && next.every((id) => stored.includes(id));
    } else if (DECIMAL_FIELDS.has(key)) {
      same = sameDecimal(old as string | null, value as string | null);
    } else {
      same = old === value;
    }
    if (!same) changes[key] = value;
  }
  return changes as UpdateUnitRequest;
}

/**
 * What the inline price edit does with the typed text, by the API's rules (docs/decisions.md
 * 2026-11-14, Q4): a price greater than 0 with at most two decimals (no grouping commas) is saved;
 * the same value as stored, or an empty field on a unit without a price, closes without a request;
 * an empty field on a unit with a price is refused, because a price cannot be removed once set;
 * anything else is not a price.
 */
export function inlinePriceAction(
  text: string,
  stored: string | null,
):
  | { kind: 'save'; priceAed: string }
  | { kind: 'unchanged' }
  | { kind: 'cannotClear' }
  | { kind: 'invalid' } {
  const value = text.trim();
  if (value === '') return stored === null ? { kind: 'unchanged' } : { kind: 'cannotClear' };
  if (!priceAedSchema.safeParse(value).success || !isPositivePrice(value)) {
    return { kind: 'invalid' };
  }
  return sameDecimal(stored, value) ? { kind: 'unchanged' } : { kind: 'save', priceAed: value };
}

/** The ids already on the units, for ?include= (at most 100, the endpoint's limit). */
export function includeIds(ids: readonly (string | null | undefined)[]): string | undefined {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))].slice(0, 100);
  return unique.length > 0 ? unique.join(',') : undefined;
}
