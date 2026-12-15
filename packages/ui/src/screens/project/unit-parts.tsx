'use client';

import type { AreaUnit, DisplayRate, Money, ProjectUnit, UnitStatus } from '@reih/contracts';
import { useLocale, useTranslations } from 'next-intl';
import { richTags } from '../../components/text';
import { Price, RateNote } from './price';
import { formatAmount } from '../../view-models/project-model';

const STATUS_TONE: Record<UnitStatus, string | undefined> = {
  available: 'success',
  reserved: 'warning',
  sold: 'danger',
  on_request: undefined,
};

export function UnitStatusBadge({ status }: { status: UnitStatus }) {
  const t = useTranslations('content.projects.units.status');
  return (
    <span className="reih-badge" data-tone={STATUS_TONE[status]}>
      {t(status)}
    </span>
  );
}

/** FR-LOC-02: an area in the user's unit, as the API sent it. */
export function UnitArea({ size, areaUnit }: { size: string; areaUnit: AreaUnit }) {
  const t = useTranslations('project.units');
  const tUnits = useTranslations('units');
  const locale = useLocale();
  return t.rich('size', {
    size: formatAmount(size, locale),
    unit: tUnits(areaUnit),
    ...richTags,
  });
}

/** A unit's price, or "Price on request": the API sends none for a unit on request. */
export function UnitPrice({ price, rate }: { price: Money | null; rate?: DisplayRate | null }) {
  const t = useTranslations('project.units');
  return price ? <Price value={price} rate={rate} /> : t('onRequest');
}

/** FR-LOC-01: the rate and its date, once above a list whose rows show both prices. */
export function ListRate({ rate }: { rate: DisplayRate | null }) {
  if (!rate) return null;
  return (
    <p className="reih-list-rate">
      <bdi dir="ltr">{rate.currency}</bdi> · <RateNote rate={rate} />
    </p>
  );
}

/** Floor, size and view of a unit on one line, under its number. */
export function UnitSummary({ unit, areaUnit }: { unit: ProjectUnit; areaUnit: AreaUnit }) {
  const t = useTranslations('project.units');
  return (
    <>
      {unit.floorLabel && (
        <>
          {t.rich('floor', { floor: unit.floorLabel, ...richTags })}
          {' · '}
        </>
      )}
      <UnitArea size={unit.size} areaUnit={areaUnit} />
      {unit.view && (
        <>
          {' · '}
          <bdi>{unit.view}</bdi>
        </>
      )}
    </>
  );
}
