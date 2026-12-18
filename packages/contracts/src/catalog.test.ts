import { describe, expect, it } from 'vitest';
import {
  catalogGenerationErrorValues,
  catalogSnapshotSchema,
  createCatalogRequestSchema,
  reorderCatalogItemsRequestSchema,
  updateCatalogItemRequestSchema,
  updateCatalogRequestSchema,
} from './catalog.js';

describe('catalog contracts (FR-CAT-01 to FR-CAT-07)', () => {
  it('FR-CAT-01 a catalog needs a title; the client name is optional', () => {
    expect(createCatalogRequestSchema.parse({ title: ' Marina ' })).toEqual({ title: 'Marina' });
    expect(createCatalogRequestSchema.safeParse({ title: '' }).success).toBe(false);
    expect(createCatalogRequestSchema.safeParse({ title: 'x', owner: 'y' }).success).toBe(false);
  });

  it('FR-CAT-03 settings: a currency code is upper-cased; an empty change is refused', () => {
    expect(updateCatalogRequestSchema.parse({ currency: 'eur' })).toEqual({ currency: 'EUR' });
    expect(updateCatalogRequestSchema.safeParse({}).success).toBe(false);
    expect(updateCatalogRequestSchema.safeParse({ language: 'fr' }).success).toBe(false);
  });

  it('FR-CAT-02 a note is marked for the client or internal, and has at most 1000 characters', () => {
    expect(updateCatalogItemRequestSchema.parse({ noteVisibility: 'client' })).toEqual({
      noteVisibility: 'client',
    });
    expect(updateCatalogItemRequestSchema.safeParse({ noteVisibility: 'public' }).success).toBe(
      false,
    );
    expect(updateCatalogItemRequestSchema.safeParse({ note: 'x'.repeat(1001) }).success).toBe(
      false,
    );
    expect(updateCatalogItemRequestSchema.parse({ note: null })).toEqual({ note: null });
  });

  it('FR-CAT-02 an order is a list of item ids for one level', () => {
    const id = '00000000-0000-4000-8000-000000000001';
    expect(reorderCatalogItemsRequestSchema.parse({ projectItemId: null, itemIds: [id] })).toEqual({
      projectItemId: null,
      itemIds: [id],
    });
    expect(
      reorderCatalogItemsRequestSchema.safeParse({ projectItemId: null, itemIds: [] }).success,
    ).toBe(false);
  });

  it('FR-CAT-05 a failure is one of a fixed list of codes, never free text', () => {
    expect(catalogGenerationErrorValues).toContain('MAP_UNAVAILABLE');
    expect(catalogGenerationErrorValues.every((code) => /^[A-Z_]+$/.test(code))).toBe(true);
  });

  it('FR-CAT-06 a snapshot of another schema version is refused, version 1 included', () => {
    expect(catalogSnapshotSchema.safeParse({ schemaVersion: 1 }).success).toBe(false);
    expect(catalogSnapshotSchema.safeParse({ schemaVersion: 3 }).success).toBe(false);
  });
});
