import { createUnitRequestSchema, type Unit, updateUnitRequestSchema } from '@reih/contracts';
import { describe, expect, it } from 'vitest';
import {
  includeIds,
  inlinePriceAction,
  unitChanges,
  unitDefaults,
  unitFormSchema,
} from './unit-form-model';

const TYPE = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c01';
const LAYOUT = '1b2c3d4e-5f6a-4b7c-9d8e-0f1a2b3c4d02';
const TAG = '2c3d4e5f-6a7b-4c8d-ae9f-1a2b3c4d5e03';
const OTHER_TAG = '3d4e5f6a-7b8c-4d9e-bfa0-2b3c4d5e6f04';

const unit: Unit = {
  id: '4e5f6a7b-8c9d-4eaf-80b1-3c4d5e6f7a05',
  projectId: '5f6a7b8c-9dae-4fb0-91c2-4d5e6f7a8b06',
  unitNumber: 'A-101',
  propertyTypeId: TYPE,
  layoutId: LAYOUT,
  unitLevelId: null,
  furnishingTypeId: null,
  bathrooms: 2,
  internalAreaSqm: '85.50',
  totalAreaSqm: null,
  floorLabel: '1',
  floorSortKey: 1,
  view: null,
  priceAed: '1250000.00',
  status: 'available',
  tagIds: [TAG],
  floorPlanMediaId: null,
  createdAt: '2026-12-03T08:00:00.000Z',
  updatedAt: '2026-12-03T08:00:00.000Z',
};

const form = (overrides: Record<string, unknown> = {}) => ({
  ...unitDefaults(),
  unitNumber: 'A-101',
  propertyTypeId: TYPE,
  layoutId: LAYOUT,
  internalAreaSqm: '85.5',
  ...overrides,
});

describe('unit form (FR-DAT-08)', () => {
  it('FR-DAT-08 a new unit becomes the POST body, empty optional fields as null', () => {
    const body = unitFormSchema.parse(form({ priceAed: ' 1250000 ', bathrooms: '2' }));
    expect(body).toEqual({
      unitNumber: 'A-101',
      propertyTypeId: TYPE,
      layoutId: LAYOUT,
      unitLevelId: null,
      furnishingTypeId: null,
      bathrooms: 2,
      internalAreaSqm: '85.5',
      totalAreaSqm: null,
      floorLabel: null,
      view: null,
      priceAed: '1250000',
      status: 'available',
      tagIds: [],
      floorPlanMediaId: null,
    });
    expect(createUnitRequestSchema.safeParse(body).success).toBe(true);
  });

  it('FR-DAT-08 the unit number, property type, layout and internal area are required', () => {
    const result = unitFormSchema.safeParse(unitDefaults());
    expect(result.error?.issues.map((issue) => issue.path.join('.')).sort()).toEqual([
      'internalAreaSqm',
      'layoutId',
      'propertyTypeId',
      'unitNumber',
    ]);
  });

  it('FR-DAT-08 prices and areas are decimal strings with at most two decimals', () => {
    for (const priceAed of ['1250000.123', '1,250,000', '-5', '1e6']) {
      expect(unitFormSchema.safeParse(form({ priceAed })).success, priceAed).toBe(false);
    }
    expect(unitFormSchema.safeParse(form({ internalAreaSqm: '85.555' })).success).toBe(false);
    expect(unitFormSchema.safeParse(form({ bathrooms: '1.5' })).success).toBe(false);
    expect(unitFormSchema.safeParse(form({ bathrooms: '21' })).success).toBe(false);
  });

  it('FR-DAT-08 a stored unit fills the form as text and saves unchanged with an empty PATCH', () => {
    const defaults = unitDefaults(unit);
    expect(defaults).toMatchObject({ bathrooms: '2', priceAed: '1250000.00', unitLevelId: '' });
    expect(unitChanges(unit, unitFormSchema.parse(defaults))).toEqual({});
  });

  it('FR-DAT-09 an edit sends only what changed; the same value written differently is no change', () => {
    const values = unitFormSchema.parse({
      ...unitDefaults(unit),
      priceAed: '1250000',
      internalAreaSqm: '85.5',
      status: 'reserved',
      tagIds: [OTHER_TAG, TAG],
      view: 'Sea',
    });
    const changes = unitChanges(unit, values);
    expect(changes).toEqual({ status: 'reserved', tagIds: [OTHER_TAG, TAG], view: 'Sea' });
    expect(updateUnitRequestSchema.safeParse(changes).success).toBe(true);
    // Clearing an optional value sends null; the same tags in another order are no change.
    expect(
      unitChanges(unit, unitFormSchema.parse({ ...unitDefaults(unit), floorLabel: '', view: ' ' })),
    ).toEqual({ floorLabel: null });
    expect(
      unitChanges(
        { ...unit, tagIds: [TAG, OTHER_TAG] },
        { ...unitFormSchema.parse(unitDefaults(unit)), tagIds: [OTHER_TAG, TAG] },
      ),
    ).toEqual({});
  });

  it('FR-DAT-08 the inline price saves a price above 0 with up to two decimals', () => {
    expect(inlinePriceAction(' 1300000 ', '1250000.00')).toEqual({
      kind: 'save',
      priceAed: '1300000',
    });
    expect(inlinePriceAction('1300000.5', null)).toEqual({ kind: 'save', priceAed: '1300000.5' });
    for (const text of ['1,300,000', '1300000.555', 'abc', '-1', '1234567890123', '0', '0.00']) {
      expect(inlinePriceAction(text, '1250000.00'), text).toEqual({ kind: 'invalid' });
    }
  });

  it('FR-DAT-09 the same price written differently sends nothing; a set price cannot be removed', () => {
    expect(inlinePriceAction('1250000', '1250000.00')).toEqual({ kind: 'unchanged' });
    // unit_history.new_value is NOT NULL, so the API refuses cannot_clear (decisions 2026-11-14).
    expect(inlinePriceAction('  ', '1250000.00')).toEqual({ kind: 'cannotClear' });
    // An on_request unit without a price stays without one.
    expect(inlinePriceAction('', null)).toEqual({ kind: 'unchanged' });
  });

  it('FR-DAT-08 a price is required unless the status is on request, and is above 0', () => {
    const issue = (overrides: Record<string, unknown>) =>
      unitFormSchema
        .safeParse(form(overrides))
        .error?.issues.map((i) => [i.path.join('.'), i.message]);
    expect(issue({ priceAed: '' })).toEqual([['priceAed', 'validation.priceRequired']]);
    expect(issue({ priceAed: '', status: 'on_request' })).toBeUndefined();
    expect(issue({ priceAed: '0', status: 'on_request' })).toEqual([
      ['priceAed', 'validation.server.out_of_range'],
    ]);
    expect(issue({ priceAed: '1' })).toBeUndefined();
  });

  it('FR-ADM-04 include names the ids already on the units, each once, at most 100', () => {
    expect(includeIds([TYPE, null, TYPE, undefined, LAYOUT])).toBe(`${TYPE},${LAYOUT}`);
    expect(includeIds([null, undefined])).toBeUndefined();
    const many = Array.from({ length: 120 }, (_, i) => `id-${i}`);
    expect(includeIds(many)?.split(',')).toHaveLength(100);
  });
});
