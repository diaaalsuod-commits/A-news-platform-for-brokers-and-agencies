'use client';

import type { ProjectCard } from '@reih/contracts';
import { useLocale, useTranslations } from 'next-intl';
import { Fragment, type ReactNode } from 'react';
import { Ltr, richTags } from '../../components/text';
import { Price } from './price';
import { formatAmount, handoverText } from '../../view-models/project-model';

const MONEY_FACTS = new Set(['priceRange', 'pricePerArea', 'serviceCharge']);

/**
 * FR-PRJ-02: the project's facts. Prices are of the available units, in the display currency with
 * the SYP price beside them; areas are in the user's unit (FR-LOC-01, FR-LOC-02). The expected and
 * the actual handover are two facts (BR-05); the actual one shows once it is recorded.
 */
export function InformationTab({ card }: { card: ProjectCard }) {
  const t = useTranslations('project.info');
  const tPanel = useTranslations('explore.panel');
  const tStage = useTranslations('content.projects.stage');
  const tOwnership = useTranslations('content.projects.ownership');
  const tUnits = useTranslations('units');
  const locale = useLocale();
  const { information: info, rate } = card;
  const unit = tUnits(card.areaUnit);

  const facts: [key: string, label: string, value: ReactNode][] = [
    ['developer', t('developer'), <bdi key="v">{card.developer.name}</bdi>],
    ['community', t('community'), <bdi key="v">{card.community.name}</bdi>],
    ['stage', t('stage'), tStage(card.stage)],
    [
      'expectedHandover',
      t('expectedHandover'),
      info.expectedHandover ? <Ltr>{handoverText(info.expectedHandover)}</Ltr> : t('notGiven'),
    ],
  ];
  if (info.actualHandoverDate) {
    facts.push([
      'actualHandover',
      t('actualHandover'),
      <Ltr key="v">{info.actualHandoverDate}</Ltr>,
    ]);
  }
  facts.push(
    [
      'ownership',
      t('ownership'),
      <Fragment key="v">
        {tOwnership(info.ownershipType)}
        {info.leaseTermYears !== null && (
          <span className="reih-fact-note">
            {t.rich('leaseTerm', { years: info.leaseTermYears, ...richTags })}
          </span>
        )}
      </Fragment>,
    ],
    [
      'propertyTypes',
      t('propertyTypes'),
      info.propertyTypes.length === 0
        ? t('notGiven')
        : info.propertyTypes.map((type, index) => (
            <Fragment key={type.id}>
              {index > 0 && t('separator')}
              <bdi>{type.name}</bdi>
            </Fragment>
          )),
    ],
    [
      'availableUnits',
      t('availableUnits'),
      t.rich('availableOf', {
        available: formatAmount(String(info.availableUnits), locale),
        total: formatAmount(String(info.totalUnits), locale),
        ...richTags,
      }),
    ],
    [
      'priceRange',
      t('priceRange'),
      info.priceRange ? <Price value={info.priceRange} rate={rate} /> : tPanel('noPrice'),
    ],
  );
  if (info.pricePerAreaRange) {
    facts.push([
      'pricePerArea',
      t('pricePerArea', { unit }),
      <Price key="v" value={info.pricePerAreaRange} rate={rate} />,
    ]);
  }
  // "Service charge when known".
  if (info.serviceCharge) {
    facts.push([
      'serviceCharge',
      t('serviceCharge', { unit }),
      <Price key="v" value={info.serviceCharge} rate={rate} />,
    ]);
  }

  return (
    <dl className="reih-card-facts">
      {facts.map(([key, label, value]) => (
        <div key={key} data-fact={key} data-money={MONEY_FACTS.has(key)}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
