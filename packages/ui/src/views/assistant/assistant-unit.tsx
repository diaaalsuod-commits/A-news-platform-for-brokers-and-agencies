'use client';

import { type AssistantItem, BASE_CURRENCY } from '@reih/contracts';
import { useTranslations } from 'next-intl';
import { useDates } from '../../components/dates';
import { richTags } from '../../components/text';
import { Amount } from '../project/price';
import { UnitArea } from '../project/unit-parts';

/** FR-AIA-01: a unit of an answer. Contact opens the Seller tab and reveals nothing (FR-CNT-01). */
export function AssistantUnit({
  item,
  outside,
  onUnit,
  onContact,
}: {
  item: AssistantItem;
  /** FR-AIA-03: an alternative says on its card, too, that it is not what was asked for. */
  outside: boolean;
  onUnit: () => void;
  onContact: () => void;
}) {
  const t = useTranslations('assistantPanel');
  const tExplore = useTranslations('explore');
  const dates = useDates();
  const { project, district, propertyType, layout, size, price, unitNumber } = item;
  const of = { number: unitNumber, project: project.name };
  return (
    <li className="reih-assistant-unit" data-outside={outside || undefined}>
      <h3>
        <bdi>{project.name}</bdi> · <bdi>{district.name}</bdi>
      </h3>
      <p>
        <bdi>{propertyType.name}</bdi> · <bdi>{layout.name}</bdi> · <UnitArea size={size} />
      </p>
      <p className="reih-assistant-price">
        <strong>
          <Amount currency={BASE_CURRENCY} min={price.syp} />
        </strong>
        {price.converted && (
          <span className="reih-muted">
            <Amount currency={price.converted.currency} min={price.converted.amount} />
          </span>
        )}
      </p>
      <p className="reih-card-badges">
        {outside && (
          <span className="reih-badge" data-tone="warning">
            {t('outside')}
          </span>
        )}
        {project.preliminary && (
          <span className="reih-badge" data-tone="warning">
            {tExplore('preliminary')}
          </span>
        )}
        {item.stale && (
          <span className="reih-badge" data-tone="warning">
            {t('stale')}
          </span>
        )}
        <span className="reih-small reih-muted">
          {t.rich('verified', { date: dates.day(item.lastVerifiedOn), ...richTags })}
        </span>
      </p>
      <div className="reih-assistant-actions">
        <button type="button" onClick={onUnit} aria-label={t('openUnitOf', of)}>
          {t('openUnit')}
        </button>
        <button type="button" onClick={onContact} aria-label={t('contactOf', of)}>
          {t('contact')}
        </button>
      </div>
    </li>
  );
}
