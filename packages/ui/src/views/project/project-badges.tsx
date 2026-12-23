'use client';

import type { ProjectCard, ProjectStage } from '@reih/contracts';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { useDates } from '../../components/dates';
import { richTags } from '../../components/text';

/** Names and sources can be in the other language (FR-LOC-03): each keeps its own direction. */
const nameTags = { ...richTags, name: (chunks: ReactNode) => <bdi>{chunks}</bdi> };

/** FR-PRJ-09, BR-06: the stage; an upcoming project is Preliminary, with its expected launch date. */
export function StageBadges({
  stage,
  expectedLaunchDate = null,
}: {
  stage: ProjectStage;
  expectedLaunchDate?: string | null;
}) {
  const t = useTranslations('project');
  const tExplore = useTranslations('explore');
  const tStage = useTranslations('content.projects.stage');
  const dates = useDates();
  return (
    <>
      <span className="reih-badge">{tStage(stage)}</span>
      {stage === 'upcoming' && (
        <span className="reih-badge" data-tone="warning">
          {tExplore('preliminary')}
        </span>
      )}
      {stage === 'upcoming' && expectedLaunchDate && (
        <span className="reih-launch">
          {t.rich('launch', { date: dates.day(expectedLaunchDate), ...richTags })}
        </span>
      )}
    </>
  );
}

/** FR-PRJ-03, BR-07: the date and source of the last verification, amber when it is too old. */
export function FreshnessBadge({ verification }: { verification: ProjectCard['verification'] }) {
  const t = useTranslations('project');
  const dates = useDates();
  const values = { date: dates.day(verification.date), source: verification.source, ...nameTags };
  return (
    <span
      className="reih-badge reih-freshness"
      data-tone={verification.isStale ? 'warning' : 'success'}
    >
      <span>
        {verification.isStale ? (
          t.rich('stale', values)
        ) : (
          <>
            <span aria-hidden="true">✓ </span>
            {t.rich('verified', values)}
          </>
        )}
      </span>
    </span>
  );
}
