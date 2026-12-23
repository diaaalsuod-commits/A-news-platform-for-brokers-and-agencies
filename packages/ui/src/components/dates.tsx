'use client';

import { useLocale, useTranslations } from 'next-intl';
import { formatDateTime, formatDay } from '../utils/format';

/**
 * NFR-06: dates and quarters as text in the screen's language, for the values of a message (which wraps
 * them in <auto>) and for places that take text only, such as an option of a list.
 */
export function useDates() {
  const locale = useLocale();
  const t = useTranslations('dates');
  return {
    day: (day: string) => formatDay(day, locale),
    dateTime: (iso: string) => formatDateTime(iso, locale),
    quarter: ({ quarter, year }: { quarter: number; year: number }) =>
      t('quarter', { quarter: String(quarter), year: String(year) }),
  };
}

/** A dash when there is no date. */
const none = <span aria-hidden="true">—</span>;

/** A calendar day (YYYY-MM-DD), isolated in its own direction. */
export function DayText({ day }: { day: string | null }) {
  const dates = useDates();
  return day ? <bdi>{dates.day(day)}</bdi> : none;
}

/** An instant in Syria time, isolated in its own direction. */
export function DateTime({ iso }: { iso: string | null }) {
  const dates = useDates();
  if (!iso) return none;
  const text = dates.dateTime(iso);
  // In a narrow column the line breaks before the time only, never inside the date.
  const time = text.lastIndexOf(' ');
  return (
    <bdi>
      <span className="reih-day">{text.slice(0, time)}</span>
      {text.slice(time)}
    </bdi>
  );
}

/** A handover quarter (BR-05), isolated in its own direction. */
export function QuarterText({ value }: { value: { quarter: number; year: number } }) {
  const dates = useDates();
  return <bdi>{dates.quarter(value)}</bdi>;
}
