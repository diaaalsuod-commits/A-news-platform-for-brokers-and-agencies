'use client';

import type { Project } from '@reih/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

export const PROJECTS_PATH = '/content/projects';
export const NEEDS_VERIFICATION_PATH = `${PROJECTS_PATH}/needs-verification`;

/**
 * After a publish, unpublish, archive, restore or verification: the project the API answered goes
 * straight into its query, so the header shows the new status and last-verified day at once
 * (FR-DAT-10), and the projects and needs-verification lists reload. The editor's tab lists
 * (media, plans, units) are left alone, since a status change does not touch them.
 */
export function useProjectUpdated() {
  const queryClient = useQueryClient();
  return useCallback(
    async (project: Project) => {
      queryClient.setQueryData(['item', `${PROJECTS_PATH}/${project.id}`], project);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['list', PROJECTS_PATH] }),
        queryClient.invalidateQueries({ queryKey: ['list', NEEDS_VERIFICATION_PATH] }),
      ]);
    },
    [queryClient],
  );
}
