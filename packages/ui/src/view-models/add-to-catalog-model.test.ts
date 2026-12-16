import { describe, expect, it } from 'vitest';
import { choiceFrom, choiceValue, initialChoice, itemCount } from './add-to-catalog-model';

const a = '3b6f3a7e-0000-4000-8000-000000000001';
const b = '3b6f3a7e-0000-4000-8000-000000000002';

describe('add to catalog (FR-CAT-01, FR-PRJ-08, FR-UNT-04)', () => {
  it('FR-CAT-01 the dialog opens on the catalog used last, if it is still there', () => {
    expect(initialChoice([{ id: a }, { id: b }], b)).toEqual({ kind: 'existing', id: b });
    expect(initialChoice([{ id: a }, { id: b }], 'gone')).toEqual({ kind: 'existing', id: a });
    expect(initialChoice([{ id: a }], null)).toEqual({ kind: 'existing', id: a });
  });

  it('FR-CAT-01 a broker with no catalog starts a new one', () => {
    expect(initialChoice([], a)).toEqual({ kind: 'new' });
  });

  it('a choice survives the radio value both ways', () => {
    expect(choiceFrom(choiceValue({ kind: 'new' }))).toEqual({ kind: 'new' });
    expect(choiceFrom(choiceValue({ kind: 'existing', id: a }))).toEqual({
      kind: 'existing',
      id: a,
    });
  });

  it('FR-CAT-01 the counter counts every project and unit item', () => {
    expect(itemCount({ projectCount: 2, unitCount: 3 })).toBe(5);
    expect(itemCount({ projectCount: 1, unitCount: 0 })).toBe(1);
  });
});
