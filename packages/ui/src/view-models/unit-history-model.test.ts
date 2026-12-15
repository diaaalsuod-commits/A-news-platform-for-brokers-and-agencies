import { describe, expect, it } from 'vitest';
import { historyAuthor } from './unit-history-model';

const ME = '3e6d4f5a-9d6b-4a76-8d84-7a9c2e4f5d04';
const OTHER = '4f7e5a6b-ae7c-4b87-9e95-8bad3f5a6e05';

describe('historyAuthor (FR-DAT-09, P4.4 rule 5)', () => {
  it('FR-DAT-09 the logged-in user reads "you", even when a name is set', () => {
    expect(historyAuthor({ changedBy: ME, changedByName: 'Data Operator' }, ME)).toEqual({
      kind: 'you',
    });
    expect(historyAuthor({ changedBy: ME, changedByName: null }, ME)).toEqual({ kind: 'you' });
  });

  it('FR-DAT-09 another user reads their display name', () => {
    expect(historyAuthor({ changedBy: OTHER, changedByName: 'Second Operator' }, ME)).toEqual({
      kind: 'name',
      name: 'Second Operator',
    });
    expect(historyAuthor({ changedBy: OTHER, changedByName: '  Padded Name ' }, ME)).toEqual({
      kind: 'name',
      name: 'Padded Name',
    });
  });

  it('FR-DAT-09 a user without a name reads "an operator"', () => {
    expect(historyAuthor({ changedBy: OTHER, changedByName: null }, ME)).toEqual({
      kind: 'operator',
    });
    expect(historyAuthor({ changedBy: OTHER, changedByName: '   ' }, ME)).toEqual({
      kind: 'operator',
    });
  });

  it('while the logged-in user is not known yet, nobody reads "you"', () => {
    for (const me of [null, undefined, '']) {
      expect(historyAuthor({ changedBy: OTHER, changedByName: 'Name' }, me)).toEqual({
        kind: 'name',
        name: 'Name',
      });
    }
  });
});
