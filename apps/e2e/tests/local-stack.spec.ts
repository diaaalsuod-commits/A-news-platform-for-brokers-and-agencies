import { expect, test } from '@playwright/test';
import { assertLocalStack } from '../local-stack';
import { isE2eName, isE2eProject, leftBehind } from './e2e-content';

const local = {
  NODE_ENV: 'development',
  APP_URL: 'https://app.localhost',
  OPS_URL: 'https://ops.localhost',
  REDIS_URL: 'redis://localhost:6379',
};

test.describe('e2e setup guard: rate limits are cleared only on a local stack', () => {
  test('NFR-08 a local stack is allowed', () => {
    expect(() => assertLocalStack(local)).not.toThrow();
    expect(() => assertLocalStack({ ...local, REDIS_URL: 'redis://127.0.0.1:6379' })).not.toThrow();
    expect(() => assertLocalStack({ ...local, NODE_ENV: 'test' })).not.toThrow();
  });

  test('NFR-08 production is refused', () => {
    expect(() => assertLocalStack({ ...local, NODE_ENV: 'production' })).toThrow(/production/);
  });

  test('NFR-08 web apps outside *.localhost are refused', () => {
    expect(() => assertLocalStack({ ...local, APP_URL: 'https://app.reih.ae' })).toThrow(/APP_URL/);
    expect(() => assertLocalStack({ ...local, OPS_URL: 'https://ops.example.test' })).toThrow(
      /OPS_URL/,
    );
    expect(() => assertLocalStack({ ...local, APP_URL: undefined })).toThrow(/APP_URL/);
  });

  test('NFR-08 a Redis on another machine is refused', () => {
    expect(() => assertLocalStack({ ...local, REDIS_URL: 'redis://cache.reih.ae:6379' })).toThrow(
      /REDIS_URL/,
    );
    expect(() => assertLocalStack({ ...local, REDIS_URL: undefined })).toThrow(/REDIS_URL/);
  });
});

test.describe('e2e content guard: what the sweep may touch, and what fails a run', () => {
  const row = (id: string, nameEn: string) => ({ id, nameEn });
  const before = {
    published: [row('1', 'Demo One'), row('2', 'Demo Two')],
    developers: [row('3', 'E2E Old Developer')],
    areas: [row('4', 'E2E Old District')],
  };

  test('D-02 only a project whose own name and developer both start with "E2E " is swept', () => {
    const project = (nameEn: string, developer: string) => ({
      nameEn,
      developer: { nameEn: developer },
    });
    expect(isE2eProject(project('E2E Map Alpha 1', 'E2E Map Developer 1'))).toBe(true);
    expect(isE2eProject(project('E2E Map Alpha 1', 'Barada Homes'))).toBe(false);
    expect(isE2eProject(project('Barada Towers', 'E2E Map Developer 1'))).toBe(false);
    for (const name of ['E2E', 'E2EMap', 'e2e map', ' E2E Map', 'The E2E Map', '']) {
      expect(isE2eName(name), name).toBe(false);
    }
  });

  test('NFR-13 a run that leaves the content as it was passes', () => {
    expect(leftBehind(before, before)).toEqual([]);
    expect(leftBehind(before, { ...before, developers: [], areas: [] })).toEqual([]);
  });

  test('NFR-13 a project left published, or one no longer published, is named even when the count is the same', () => {
    const after = { ...before, published: [row('1', 'Demo One'), row('9', 'E2E Left')] };
    expect(leftBehind(before, after)).toEqual([
      'published by the run and still published: 9 E2E Left',
      'published before the run and no longer: 2 Demo Two',
    ]);
  });

  test('NFR-13 more active e2e developers or areas than at the start are named', () => {
    const after = {
      ...before,
      developers: [...before.developers, row('5', 'E2E New Developer')],
      areas: [...before.areas, row('6', 'E2E New District')],
    };
    expect(leftBehind(before, after)).toEqual([
      'e2e developer still active: 5 E2E New Developer',
      'e2e area still active: 6 E2E New District',
    ]);
  });
});
