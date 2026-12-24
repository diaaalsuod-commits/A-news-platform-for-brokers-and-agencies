import { describe, expect, it } from 'vitest';
import { matchName } from '../../../src/policies/assistant/name-match.policy.js';

const name = (id: string, similarity: number, exact = false) => ({ id, similarity, exact });

describe('FR-AIA-05 which stored name is meant', () => {
  it('the same letters win over any similar name', () => {
    expect(matchName([name('mazraa', 0.9), name('mezzeh', 1, true)])).toEqual({
      outcome: 'found',
      value: name('mezzeh', 1, true),
    });
  });

  it('asks when two names have the same letters, as a governorate and its district', () => {
    const both = [name('daraa', 1, true), name('daraa city', 1, true)];
    expect(matchName(both)).toEqual({ outcome: 'ambiguous', options: both });
  });

  it('takes a similar name that is far ahead', () => {
    expect(matchName([name('b', 0.35), name('a', 0.6)])).toMatchObject({
      outcome: 'found',
      value: { id: 'a' },
    });
  });

  it('asks when two similar names are close', () => {
    expect(matchName([name('a', 0.6), name('b', 0.5)])).toMatchObject({ outcome: 'ambiguous' });
  });

  it('asks about one name that is only a little similar', () => {
    expect(matchName([name('a', 0.4)])).toEqual({
      outcome: 'ambiguous',
      options: [name('a', 0.4)],
    });
  });

  it('asks about «المزعة»: المزرعة at 0.38 and المزة at 0.29', () => {
    expect(matchName([name('mazraa', 0.38), name('mezzeh', 0.29)])).toMatchObject({
      outcome: 'ambiguous',
      options: [{ id: 'mazraa' }, { id: 'mezzeh' }],
    });
  });

  it('offers three names at most, the most similar first', () => {
    const match = matchName([name('d', 0.31), name('a', 0.4), name('b', 0.39), name('c', 0.38)]);
    expect(match).toMatchObject({ options: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] });
  });

  it('finds nothing in names that have nothing in common', () => {
    expect(matchName([name('a', 0.24)])).toEqual({ outcome: 'none' });
    expect(matchName([])).toEqual({ outcome: 'none' });
  });
});
