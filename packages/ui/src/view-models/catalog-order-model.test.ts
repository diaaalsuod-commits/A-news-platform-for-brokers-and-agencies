import { describe, expect, it } from 'vitest';
import {
  dropItem,
  dropPlace,
  inOrder,
  moveItem,
  moveLimits,
  shownOrder,
} from './catalog-order-model';

const ids = ['a', 'b', 'c'];

describe('catalog order (FR-CAT-02, NFR-14)', () => {
  it('NFR-14 FR-CAT-02 the up and down buttons swap an item with its neighbour', () => {
    expect(moveItem(ids, 'b', 'up')).toEqual(['b', 'a', 'c']);
    expect(moveItem(ids, 'b', 'down')).toEqual(['a', 'c', 'b']);
  });

  it('NFR-14 a move past the edge, or of an unknown item, changes nothing', () => {
    expect(moveItem(ids, 'a', 'up')).toBeNull();
    expect(moveItem(ids, 'c', 'down')).toBeNull();
    expect(moveItem(ids, 'x', 'up')).toBeNull();
    expect(moveLimits(ids, 'a')).toEqual({ up: false, down: true });
    expect(moveLimits(ids, 'b')).toEqual({ up: true, down: true });
    expect(moveLimits(ids, 'c')).toEqual({ up: true, down: false });
    expect(moveLimits(['a'], 'a')).toEqual({ up: false, down: false });
  });

  it('FR-CAT-02 a drop puts the dragged item before or after its target; every item stays once', () => {
    expect(dropItem(ids, 'c', 'a', 'before')).toEqual(['c', 'a', 'b']);
    expect(dropItem(ids, 'a', 'c', 'after')).toEqual(['b', 'c', 'a']);
    expect(dropItem(ids, 'a', 'b', 'after')).toEqual(['b', 'a', 'c']);
    expect(dropItem(['a', 'b', 'c', 'd'], 'a', 'c', 'before')).toEqual(['b', 'a', 'c', 'd']);
  });

  it('FR-CAT-02 a drop on itself, in the same place or from another level sends nothing', () => {
    expect(dropItem(ids, 'b', 'b', 'before')).toBeNull();
    expect(dropItem(ids, 'a', 'b', 'before')).toBeNull();
    expect(dropItem(ids, 'b', 'a', 'after')).toBeNull();
    expect(dropItem(ids, 'x', 'a', 'before')).toBeNull();
  });

  it('the first half of the item under the pointer drops before it', () => {
    expect(dropPlace(10, 0, 40)).toBe('before');
    expect(dropPlace(30, 0, 40)).toBe('after');
  });

  it('the order just sent is shown until the reloaded catalog has it, unless the items changed', () => {
    expect(shownOrder(ids, null)).toEqual(ids);
    expect(shownOrder(ids, ['c', 'b', 'a'])).toEqual(['c', 'b', 'a']);
    // An item was added or removed meanwhile: the loaded order wins.
    expect(shownOrder(['a', 'b'], ['c', 'b', 'a'])).toEqual(['a', 'b']);
  });

  it('puts items in the given order', () => {
    const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    expect(inOrder(items, ['c', 'a', 'b'], (item) => item.id).map((item) => item.id)).toEqual([
      'c',
      'a',
      'b',
    ]);
  });
});
