import { describe, expect, it } from 'vitest';
import {
  groupItems,
  isExactOrder,
  levelOf,
  nextPosition,
  removedWith,
} from '../../../src/policies/catalog/item.policy.js';

const project = (id: string, projectId: string, position: number) => ({
  id,
  projectId,
  unitId: null,
  position,
});
const unit = (id: string, projectId: string, unitId: string, position: number) => ({
  id,
  projectId,
  unitId,
  position,
});

const items = [
  unit('u2', 'pA', 'x2', 1),
  project('B', 'pB', 0),
  unit('u1', 'pA', 'x1', 0),
  project('A', 'pA', 1),
  unit('u3', 'pB', 'x3', 0),
];

describe('catalog item policy (FR-CAT-01, FR-CAT-02)', () => {
  it('FR-CAT-01 an added unit appears under its project, both in their order', () => {
    expect(
      groupItems(items).map((group) => [group.project.id, group.units.map((item) => item.id)]),
    ).toEqual([
      ['B', ['u3']],
      ['A', ['u1', 'u2']],
    ]);
  });

  it('FR-CAT-02 a level is the projects, or the units of one project', () => {
    expect(levelOf(items, null).map((item) => item.id)).toEqual(['B', 'A']);
    expect(levelOf(items, project('A', 'pA', 1)).map((item) => item.id)).toEqual(['u2', 'u1']);
  });

  it('FR-CAT-01 a new item goes after the last one of its level', () => {
    expect(nextPosition([])).toBe(0);
    expect(nextPosition(levelOf(items, null))).toBe(2);
    expect(nextPosition(levelOf(items, project('A', 'pA', 1)))).toBe(2);
  });

  it('FR-CAT-02 a new order names every item of the level once, and nothing else', () => {
    const level = levelOf(items, null);
    expect(isExactOrder(level, ['A', 'B'])).toBe(true);
    expect(isExactOrder(level, ['A'])).toBe(false);
    expect(isExactOrder(level, ['A', 'A'])).toBe(false);
    expect(isExactOrder(level, ['A', 'B', 'u1'])).toBe(false);
    expect(isExactOrder(level, ['A', 'u1'])).toBe(false);
  });

  it('FR-CAT-02 removing a project takes its units with it; removing a unit takes only it', () => {
    expect(
      removedWith(items, project('A', 'pA', 1))
        .map((item) => item.id)
        .sort(),
    ).toEqual(['A', 'u1', 'u2']);
    const one = unit('u1', 'pA', 'x1', 0);
    expect(removedWith(items, one)).toEqual([one]);
  });
});
