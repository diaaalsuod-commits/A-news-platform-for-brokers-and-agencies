'use client';

import { BASE_CURRENCY, type DisplayRate, type Money, type MoneyRange } from '@reih/contracts';
import { useLocale, useTranslations } from 'next-intl';
import { useDates } from '../../components/dates';
import { richTags } from '../../components/text';
import { useCurrencyLabel } from '../explore/filter-bar';
import { formatMoneyAmount, formatRate, rangeEnds } from '../../view-models/project-model';

/** An amount, or the two ends of a range, in one currency. */
export function Amount({ currency, min, max }: { currency: string; min: string; max?: string }) {
  const t = useTranslations('project.price');
  const locale = useLocale();
  const label = useCurrencyLabel(currency);
  return max === undefined ? (
    <span className="reih-amount">
      {t.rich('one', {
        currency: label,
        amount: formatMoneyAmount(min, currency, locale),
        ...richTags,
      })}
    </span>
  ) : (
    <span className="reih-amount">
      {t.rich('range', {
        currency: label,
        min: formatMoneyAmount(min, currency, locale),
        max: formatMoneyAmount(max, currency, locale),
        ...richTags,
      })}
    </span>
  );
}

/** FR-LOC-01: the rate behind the converted amounts, with its date in Syria. */
export function RateNote({ rate }: { rate: DisplayRate }) {
  const t = useTranslations('project.price');
  const dates = useDates();
  return (
    <span className="reih-rate">
      {t.rich('rate', {
        rate: formatRate(rate.sypPerUnit),
        date: dates.day(rate.effectiveDate),
        ...richTags,
      })}
    </span>
  );
}

/**
 * BR-03: a price or a range in the display currency, with the SYP amount always beside it; in SYP
 * alone when that is the display currency or it has no rate. rate adds the rate and its date after
 * the SYP amount (FR-LOC-01); a list that shows them once above its rows leaves it out.
 */
export function Price({ value, rate }: { value: Money | MoneyRange; rate?: DisplayRate | null }) {
  const shown = 'min' in value ? rangeEnds(value) : value;
  const [min, max] = 'min' in shown ? [shown.min, shown.max] : [shown, undefined];
  const syp = <Amount currency={BASE_CURRENCY} min={min.syp} max={max?.syp} />;
  if (!min.converted || (max && !max.converted)) return syp;
  return (
    <>
      <Amount
        currency={min.converted.currency}
        min={min.converted.amount}
        max={max?.converted?.amount}
      />
      <span className="reih-price-syp">
        {syp}
        {rate && (
          <>
            {' · '}
            <RateNote rate={rate} />
          </>
        )}
      </span>
    </>
  );
}
