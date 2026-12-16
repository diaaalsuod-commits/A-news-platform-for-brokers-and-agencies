'use client';

import {
  type AddCatalogItemRequest,
  type CatalogItemAdded,
  catalogItemAddedSchema,
  catalogDetailSchema,
  catalogListResponseSchema,
  type CatalogSummary,
  catalogSummarySchema,
  type CatalogVersion,
  catalogVersionSchema,
  type CreateCatalogRequest,
  MAX_PAGE_SIZE,
  type ReorderCatalogItemsRequest,
  type UpdateCatalogItemRequest,
  type UpdateCatalogRequest,
} from '@reih/contracts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useApi } from '../api/hooks';
import { useRefreshLists, withQuery } from '../api/lists';
import { ApiError } from '../api/errors';
import { TABLE_PAGE_SIZE } from '../view-models/table-model';
import { listPollInterval, pollInterval } from '../view-models/catalog-versions-model';

/**
 * The broker's catalogs (SRS 4.8) through the P7.1 API. Every key holds a path under /catalogs, so
 * one refresh after a change reloads the library, the dialog's list and the open catalog together.
 */
export const CATALOGS_PATH = '/catalogs';

const catalogPath = (id: string) => `${CATALOGS_PATH}/${encodeURIComponent(id)}`;
const versionPath = (id: string, versionNo: number) => `${catalogPath(id)}/versions/${versionNo}`;

/** FR-CAT-07: one page of the library, read again every 2 s while a row is generating. */
export function useCatalogList(q: string, page: number, pageSize: number = TABLE_PAGE_SIZE) {
  const api = useApi();
  return useQuery({
    queryKey: ['list', CATALOGS_PATH, { q }, page, pageSize],
    queryFn: ({ signal }) =>
      api.get(withQuery(CATALOGS_PATH, { q, page: String(page), pageSize: String(pageSize) }), {
        schema: catalogListResponseSchema,
        signal,
      }),
    placeholderData: keepPreviousData,
    refetchInterval: (query) => listPollInterval(query.state.data?.items),
  });
}

/** FR-CAT-01: the catalogs the add dialog offers, the most recently changed first. */
export function useCatalogChoices(enabled: boolean) {
  const api = useApi();
  return useQuery({
    enabled,
    queryKey: ['list', CATALOGS_PATH, { picker: true }],
    queryFn: ({ signal }) =>
      api.get(withQuery(CATALOGS_PATH, { page: '1', pageSize: String(MAX_PAGE_SIZE) }), {
        schema: catalogListResponseSchema,
        signal,
      }),
  });
}

/** FR-CAT-01 to FR-CAT-06: one catalog with its items, settings and versions. */
export function useCatalog(id: string) {
  const api = useApi();
  return useQuery({
    queryKey: ['catalog', catalogPath(id)],
    queryFn: ({ signal }) => api.get(catalogPath(id), { schema: catalogDetailSchema, signal }),
  });
}

/**
 * FR-CAT-05, SRS 3.3: a running version read every 2 seconds. Reading stops when it is ready or
 * failed, and when the view that shows it goes away (the PDF is still made: leaving the page does
 * not stop the generation).
 */
export function useVersionPoll(catalogId: string, version: CatalogVersion | null) {
  const api = useApi();
  const versionNo = version?.versionNo ?? 0;
  return useQuery({
    enabled: version !== null && pollInterval(version.status) !== false,
    queryKey: ['catalog-version', versionPath(catalogId, versionNo)],
    queryFn: ({ signal }) =>
      api.get(versionPath(catalogId, versionNo), { schema: catalogVersionSchema, signal }),
    refetchInterval: (query) => pollInterval(query.state.data?.status ?? version?.status),
    // The answer of the previous version is never shown for a new one.
    placeholderData: undefined,
  });
}

/** Every change a screen can make to a catalog; each reloads what shows the catalogs afterwards. */
export function useCatalogActions() {
  const api = useApi();
  const refresh = useRefreshLists();
  return useMemo(() => {
    const changed = async <T>(work: Promise<T>): Promise<T> => {
      const result = await work;
      await refresh(CATALOGS_PATH);
      return result;
    };
    return {
      create: (body: CreateCatalogRequest): Promise<CatalogSummary> =>
        changed(api.post(CATALOGS_PATH, { body, schema: catalogSummarySchema })),
      update: (id: string, body: UpdateCatalogRequest): Promise<CatalogSummary> =>
        changed(api.patch(catalogPath(id), { body, schema: catalogSummarySchema })),
      remove: (id: string): Promise<void> => changed(api.delete(catalogPath(id))),
      duplicate: (id: string, title?: string): Promise<CatalogSummary> =>
        changed(
          api.post(`${catalogPath(id)}/duplicate`, {
            body: title ? { title } : {},
            schema: catalogSummarySchema,
          }),
        ),
      addItem: (id: string, body: AddCatalogItemRequest): Promise<CatalogItemAdded> =>
        changed(api.post(`${catalogPath(id)}/items`, { body, schema: catalogItemAddedSchema })),
      updateItem: (id: string, itemId: string, body: UpdateCatalogItemRequest): Promise<void> =>
        changed(api.patch(`${catalogPath(id)}/items/${encodeURIComponent(itemId)}`, { body })),
      removeItem: (id: string, itemId: string): Promise<void> =>
        changed(api.delete(`${catalogPath(id)}/items/${encodeURIComponent(itemId)}`)),
      reorder: (id: string, body: ReorderCatalogItemsRequest): Promise<void> =>
        changed(api.put(`${catalogPath(id)}/items/order`, { body })),
      generate: (id: string): Promise<CatalogVersion> =>
        changed(api.post(`${catalogPath(id)}/generate`, { schema: catalogVersionSchema })),
      retry: (id: string, versionNo: number): Promise<CatalogVersion> =>
        changed(api.post(`${versionPath(id, versionNo)}/retry`, { schema: catalogVersionSchema })),
      /**
       * FR-CAT-07: saves a ready PDF. The version is read again first, because a signed link works
       * for a few minutes only (SRS 3.2).
       */
      download: async (id: string, versionNo: number): Promise<void> => {
        const version = await api.get(versionPath(id, versionNo), { schema: catalogVersionSchema });
        if (!version.downloadUrl) throw new ApiError('NOT_FOUND', 404);
        const link = document.createElement('a');
        link.href = version.downloadUrl;
        link.download = '';
        link.click();
      },
    };
  }, [api, refresh]);
}
