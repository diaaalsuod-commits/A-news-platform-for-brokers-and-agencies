'use client';

import type { ProjectStage } from '@reih/contracts';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef } from 'react';
import { richTags } from '../../text';
import { compactAed } from './explore-model';

/** What the placeholder shows: the map's own data for the project (FR-MAP-02). */
export interface PanelProject {
  id: string;
  name: string;
  stage: ProjectStage;
  /** Null when the map has no price for it (search pick before the map loaded, no available unit). */
  minPriceAed: string | null;
}

/**
 * The project panel placeholder (P5.2, answer 2 corrected): the name, the stage, Preliminary for an
 * upcoming project (BR-06) and the AED price only; the full card comes in Phase 6 (FR-PRJ-01 to
 * FR-PRJ-09). It floats over the map at the end of the row, so opening it never moves the map;
 * on a phone it is the card at the bottom (reference 06b). Close gives the focus back to the pin
 * (FR-MAP-02, change H).
 */
export function ProjectPanel({ project, onClose }: { project: PanelProject; onClose: () => void }) {
  const t = useTranslations('explore.panel');
  const tExplore = useTranslations('explore');
  const tStage = useTranslations('content.projects.stage');
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);

  // A new project: its name is read out and Tab continues inside the panel.
  useEffect(() => {
    heading.current?.focus();
  }, [project.id]);

  return (
    <aside
      className="reih-project-panel"
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="reih-project-panel-head">
        <h2 id={titleId} ref={heading} tabIndex={-1}>
          <bdi>{project.name}</bdi>
        </h2>
        <button
          type="button"
          className="reih-panel-close"
          aria-label={t('close')}
          onClick={onClose}
        >
          <span aria-hidden="true">✕</span>
        </button>
      </div>
      <p className="reih-project-panel-badges">
        <span className="reih-badge">{tStage(project.stage)}</span>
        {project.stage === 'upcoming' && (
          <span className="reih-badge" data-tone="warning">
            {tExplore('preliminary')}
          </span>
        )}
      </p>
      <p className="reih-project-panel-price">
        {project.minPriceAed
          ? t.rich('from', {
              price: compactAed(project.minPriceAed) ?? project.minPriceAed,
              ...richTags,
            })
          : t('noPrice')}
      </p>
    </aside>
  );
}
