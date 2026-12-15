'use client';

import { MAX_PAGE_SIZE } from '@reih/contracts';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { TABLE_PAGE_SIZE } from '../view-models/table-model';
import { useApi } from './hooks';

interface ListPage<T> {
  items: T[];
  total: number;
}

/** A path with its filters as query parameters; empty filters are left out. */
export function withQuery(path: string, params: Record<string, string | undefined> = {}): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(name, value);
  }
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

/**
 * Every item of an API list, read in pages of 100 (the API's maximum), for the DataTable to sort
 * and page. The admin lists are small; filters such as q and status still go to the API.
 */
export function useFullList<T>(
  path: string,
  params: Record<string, string | undefined> = {},
  /** enabled: false waits, for a list that depends on a choice not made yet. */
  options: { enabled?: boolean } = {},
) {
  const api = useApi();
  return useQuery({
    enabled: options.enabled ?? true,
    queryKey: ['list', path, params],
    queryFn: async () => {
      const items: T[] = [];
      for (let page = 1; ; page += 1) {
        const result = await api.get<ListPage<T>>(
          withQuery(path, { ...params, page: String(page), pageSize: String(MAX_PAGE_SIZE) }),
        );
        items.push(...result.items);
        if (result.items.length === 0 || items.length >= result.total) return items;
      }
    },
  });
}

/**
 * One page of an API list, for a DataTable with server paging (lists too long to load whole, such
 * as projects). The page shown stays while the next one loads.
 */
export function usePagedList<T>(
  path: string,
  params: Record<string, string | undefined>,
  page: number,
  pageSize: number = TABLE_PAGE_SIZE,
) {
  const api = useApi();
  return useQuery({
    queryKey: ['list', path, params, page, pageSize],
    queryFn: () =>
      api.get<ListPage<T>>(
        withQuery(path, { ...params, page: String(page), pageSize: String(pageSize) }),
      ),
    placeholderData: keepPreviousData,
  });
}

/** After a change: reloads every list and item under this path, so all views agree. */
export function useRefreshLists() {
  const queryClient = useQueryClient();
  return useCallback(
    (path: string) =>
      queryClient.invalidateQueries({
        predicate: (query) =>
          query.queryKey.some((part) => typeof part === 'string' && part.startsWith(path)),
      }),
    [queryClient],
  );
}
