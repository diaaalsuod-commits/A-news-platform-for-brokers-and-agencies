'use client';

import { useLocale, useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useRef } from 'react';
import { LoadState } from '../../components/shell';
import { Ltr, richTags } from '../../components/text';
import type { DisplayPrefs } from '../../view-models/explore-model';
import { StageBadges } from './project-badges';
import { formatAmount } from '../../view-models/project-model';
import { SignedImage } from './signed-image';
import { UnitArea, UnitPrice, UnitStatusBadge } from './unit-parts';
import { isGone, useUnitCard } from '../../hooks/use-project-card';
import { useSignedFiles } from '../../hooks/use-signed-files';
import { AddToCatalogButton } from '../catalog/add-to-catalog';

/**
 * FR-UNT-02, FR-UNT-04 (reference 07): one unit, in the Units tab of the panel and beside the full
 * list. The AED price is always next to a converted one (BR-03), and the project's Preliminary label
 * shows here too (BR-06). Contact opens the Seller section; it never reveals a number by itself.
 */
export function UnitCard({
  projectId,
  unitId,
  prefs,
  heading: Heading = 'h3',
  takeFocus = true,
  onContact,
}: {
  projectId: string;
  unitId: string;
  prefs: DisplayPrefs;
  heading?: 'h2' | 'h3';
  /** False for a card that comes back by itself with the page. */
  takeFocus?: boolean;
  onContact?: () => void;
}) {
  const t = useTranslations('project.units');
  const tProject = useTranslations('project');
  const tUnits = useTranslations('units');
  const locale = useLocale();
  const article = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { unit, pending, error, reload, arrivedAt } = useUnitCard(projectId, unitId, prefs);
  const files = useSignedFiles({
    arrivedAt,
    freshFile: async () => (await reload())?.floorPlan ?? null,
  });

  useEffect(() => {
    if (takeFocus) heading.current?.focus();
  }, [takeFocus, unitId]);

  const gone = isGone(error);
  const shown = gone ? undefined : unit;
  const loaded = shown !== undefined;

  // The card grows when it arrives: a unit chosen here is brought into view, whole if it fits.
  useEffect(() => {
    if (!takeFocus || !loaded) return;
    article.current?.scrollIntoView({ block: Heading === 'h3' ? 'start' : 'nearest' });
  }, [takeFocus, loaded, Heading]);

  const facts: [key: string, label: string, value: ReactNode][] = [];
  if (shown) {
    const area = tUnits(shown.areaUnit);
    facts.push(
      ['propertyType', t('facts.propertyType'), <bdi key="v">{shown.propertyType.name}</bdi>],
      ['layout', t('facts.layout'), <bdi key="v">{shown.layout.name}</bdi>],
      ['size', t('facts.size'), <UnitArea key="v" size={shown.size} areaUnit={shown.areaUnit} />],
    );
    if (shown.pricePerArea) {
      facts.push([
        'pricePerArea',
        t('facts.pricePerArea', { unit: area }),
        <UnitPrice key="v" price={shown.pricePerArea} />,
      ]);
    }
    if (shown.floorLabel) {
      facts.push(['floor', t('facts.floor'), <Ltr key="v">{shown.floorLabel}</Ltr>]);
    }
    if (shown.view) facts.push(['view', t('facts.view'), <bdi key="v">{shown.view}</bdi>]);
    if (shown.totalArea) {
      facts.push([
        'totalArea',
        t('facts.totalArea'),
        <UnitArea key="v" size={shown.totalArea} areaUnit={shown.areaUnit} />,
      ]);
    }
    if (shown.bathrooms !== null) {
      facts.push([
        'bathrooms',
        t('facts.bathrooms'),
        <Ltr key="v">{formatAmount(String(shown.bathrooms), locale)}</Ltr>,
      ]);
    }
    if (shown.unitLevel) {
      facts.push(['unitLevel', t('facts.unitLevel'), <bdi key="v">{shown.unitLevel.name}</bdi>]);
    }
    if (shown.furnishingType) {
      facts.push([
        'furnishing',
        t('facts.furnishing'),
        <bdi key="v">{shown.furnishingType.name}</bdi>,
      ]);
    }
  }

  return (
    <article ref={article} className="reih-unit-card" aria-label={t('cardTitle')}>
      {shown?.image && (
        <SignedImage
          key={shown.image.id}
          className="reih-unit-image"
          url={shown.image.url}
          alt={shown.image.title}
          freshUrl={async () => (await reload())?.image?.url ?? null}
          onRetry={() => heading.current?.focus()}
        />
      )}
      <div className="reih-unit-head">
        <Heading ref={heading} tabIndex={-1}>
          {shown ? (
            <>
              {t.rich('unit', { number: shown.unitNumber, ...richTags })} ·{' '}
              <bdi>{shown.layout.name}</bdi>
            </>
          ) : (
            t('cardTitle')
          )}
        </Heading>
        {shown && <UnitStatusBadge status={shown.status} />}
      </div>
      {gone ? (
        <div role="alert" className="reih-alert" data-tone="info">
          <p>{t('gone')}</p>
        </div>
      ) : (
        <LoadState
          pending={pending}
          error={unit ? null : error}
          onRetry={() => {
            heading.current?.focus();
            void reload();
          }}
        >
          {shown && (
            <>
              {shown.project.stage === 'upcoming' && (
                <p className="reih-card-badges">
                  <StageBadges
                    stage={shown.project.stage}
                    expectedLaunchDate={shown.project.expectedLaunchDate}
                  />
                </p>
              )}
              <p className="reih-unit-price">
                <UnitPrice price={shown.price} rate={shown.rate} />
              </p>
              <dl className="reih-card-facts">
                {facts.map(([key, label, value]) => (
                  <div key={key} data-fact={key}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              {shown.tags.length > 0 && (
                <ul className="reih-unit-tags" aria-label={t('facts.tags')}>
                  {shown.tags.map((tag) => (
                    <li key={tag.id} className="reih-badge">
                      <bdi>{tag.name}</bdi>
                    </li>
                  ))}
                </ul>
              )}
              {shown.floorPlan && (
                <button type="button" onClick={() => void files.view(shown.floorPlan!)}>
                  {/* One element: a button puts a gap between its parts. */}
                  <span>{t.rich('floorPlan', richTags)}</span>
                </button>
              )}
              {files.failedId && (
                <p role="alert" className="reih-inline-error">
                  {tProject('fileFailed')}
                </p>
              )}
              <div className="reih-unit-actions">
                {/* FR-UNT-04: the unit appears under its project in the chosen catalog. */}
                <AddToCatalogButton
                  projectId={projectId}
                  unitId={shown.id}
                  label={{ kind: 'unit', number: shown.unitNumber }}
                  detail={
                    <>
                      <bdi>{shown.project.name}</bdi> · <bdi>{shown.layout.name}</bdi> ·{' '}
                      <UnitPrice price={shown.price} />
                    </>
                  }
                />
                {onContact && (
                  <button type="button" onClick={onContact}>
                    {t('contact')}
                  </button>
                )}
              </div>
            </>
          )}
        </LoadState>
      )}
    </article>
  );
}
