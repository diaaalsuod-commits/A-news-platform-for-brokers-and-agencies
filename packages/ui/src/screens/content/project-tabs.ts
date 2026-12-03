/** The project editor's tabs (P4.4 parts b and c), in the address as ?tab=. */
export const PROJECT_TABS = ['details', 'amenities', 'media', 'plans', 'units'] as const;
export type ProjectTab = (typeof PROJECT_TABS)[number];

/** The address of one tab of a project; an unknown tab shows Details. */
export function projectTabHref(projectId: string, tab: ProjectTab): string {
  return `/projects/${projectId}?tab=${tab}`;
}
