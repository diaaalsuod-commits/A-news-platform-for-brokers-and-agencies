'use client';

import type { GenerationStatus } from '@reih/contracts';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { richTags } from '../../components/text';
import { statusTone } from '../../view-models/catalog-versions-model';

/** The roles of the catalog screens (SRS 3.1): the Broker and the Agency Admin. */
export const CATALOG_ROLES = ['broker', 'agency_admin'] as const;

/**
 * Rich-text tags of the catalog messages: <user> keeps text the broker or the content team typed
 * (a title, a client or project name) in its own direction inside a message of either language.
 */
export const userTags = { ...richTags, user: (chunks: ReactNode) => <bdi>{chunks}</bdi> };

/** FR-CAT-05, FR-CAT-07: draft before the first PDF, then the newest version's status. */
export function CatalogStatusBadge({
  status,
  progress = 0,
}: {
  status: GenerationStatus | 'draft';
  progress?: number;
}) {
  const t = useTranslations('catalogs.status');
  return (
    <span className="reih-badge" data-tone={status === 'draft' ? undefined : statusTone(status)}>
      {status === 'generating'
        ? t.rich('generatingProgress', { progress, ...richTags })
        : t(status)}
    </span>
  );
}
