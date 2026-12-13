'use client';

import { type ProjectCard, projectCardSchema } from '@reih/contracts';
import { useQuery } from '@tanstack/react-query';
import { useLocale } from 'next-intl';
import { useCallback } from 'react';
import { ApiError } from '../../api/errors';
import { useApi } from '../../api/hooks';
import type { DisplayPrefs } from '../explore/explore-model';
import { displaySearch } from './project-model';

/** A draft, archived or unknown project (BR-08): the same answer whether it ever was published. */
export const isGone = (error: unknown): boolean =>
  error instanceof ApiError && error.status === 404;

/**
 * GET /projects/:id, the whole card in one answer (FR-PRJ-01 to FR-PRJ-07, FR-PRJ-09, FR-UNT-01).
 * The language, the currency and the area unit are in the key, so changing one loads the card again
 * (FR-LOC-01 to FR-LOC-03) while the card on screen stays until the new one arrives.
 */
export function useProjectCard(id: string, prefs: DisplayPrefs) {
  const api = useApi();
  const locale = useLocale();
  const query = useQuery({
    queryKey: ['project-card', id, locale, prefs.currency, prefs.areaUnit],
    queryFn: ({ signal }) =>
      api.get(`/projects/${id}?${displaySearch(prefs)}`, { schema: projectCardSchema, signal }),
    placeholderData: (previous) => (previous?.id === id ? previous : undefined),
  });
  const { refetch } = query;
  /** The card again, with fresh signed links; null when it did not arrive. Callers share one request. */
  const reload = useCallback(async (): Promise<ProjectCard | null> => {
    const result = await refetch({ cancelRefetch: false });
    return result.isSuccess ? result.data : null;
  }, [refetch]);
  return { card: query.data, pending: query.isPending, error: query.error, reload };
}
