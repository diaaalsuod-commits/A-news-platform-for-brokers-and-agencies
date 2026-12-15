'use client';

import {
  type ProjectCard,
  projectCardSchema,
  type ProjectUnitCard,
  projectUnitCardSchema,
  projectUnitListResponseSchema,
} from '@reih/contracts';
import { useQuery } from '@tanstack/react-query';
import { useLocale } from 'next-intl';
import { useCallback } from 'react';
import { ApiError } from '../../api/errors';
import { useApi } from '../../api/hooks';
import type { DisplayPrefs } from '../../view-models/explore-model';
import { displaySearch } from '../../view-models/project-model';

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
  return {
    card: query.data,
    pending: query.isPending,
    error: query.error,
    reload,
    /** When the card arrived, by the browser's clock: the age of its signed links (SRS 3.2). */
    arrivedAt: query.dataUpdatedAt,
  };
}

/** GET /projects/:id/units: search is unitsListSearch or groupSearch (FR-UNT-01, FR-UNT-03). */
export function useProjectUnits(projectId: string, search: string, prefs: DisplayPrefs) {
  const api = useApi();
  const locale = useLocale();
  return useQuery({
    queryKey: ['project-units', projectId, locale, prefs.currency, prefs.areaUnit, search],
    queryFn: ({ signal }) =>
      api.get(`/projects/${projectId}/units?${search}&${displaySearch(prefs)}`, {
        schema: projectUnitListResponseSchema,
        signal,
      }),
    // The rows on screen stay while the next page, sort or status loads.
    placeholderData: (previous) => (previous?.project.id === projectId ? previous : undefined),
  });
}

/** GET /projects/:id/units/:unitId, the unit card (FR-UNT-02). */
export function useUnitCard(projectId: string, unitId: string, prefs: DisplayPrefs) {
  const api = useApi();
  const locale = useLocale();
  const query = useQuery({
    queryKey: ['project-unit', unitId, locale, prefs.currency, prefs.areaUnit],
    queryFn: ({ signal }) =>
      api.get(`/projects/${projectId}/units/${unitId}?${displaySearch(prefs)}`, {
        schema: projectUnitCardSchema,
        signal,
      }),
    placeholderData: (previous) => (previous?.id === unitId ? previous : undefined),
  });
  const { refetch } = query;
  const reload = useCallback(async (): Promise<ProjectUnitCard | null> => {
    const result = await refetch({ cancelRefetch: false });
    return result.isSuccess ? result.data : null;
  }, [refetch]);
  return {
    unit: query.data,
    pending: query.isPending,
    error: query.error,
    reload,
    arrivedAt: query.dataUpdatedAt,
  };
}
