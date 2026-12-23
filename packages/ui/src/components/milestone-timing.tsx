'use client';

import type { MilestoneTiming as Timing } from '@reih/contracts';
import { useTranslations } from 'next-intl';
import { useDates } from './dates';
import { richTags } from './text';

/**
 * A payment milestone's timing, with its date, construction share or months after handover: the same
 * words in the Data Operator's editor and on the broker's project card (FR-DAT-07, FR-PRJ-05).
 */
export function MilestoneTiming({
  milestone,
}: {
  milestone: {
    timing: Timing;
    dueDate: string | null;
    constructionPct: number | null;
    monthsAfterHandover: number | null;
  };
}) {
  const t = useTranslations('content.projects.plans.timing');
  const dates = useDates();
  switch (milestone.timing) {
    case 'on_date':
      return t.rich('onDateValue', {
        date: milestone.dueDate ? dates.day(milestone.dueDate) : '',
        ...richTags,
      });
    case 'construction_stage':
      return t.rich('constructionStageValue', { pct: milestone.constructionPct ?? 0, ...richTags });
    case 'after_handover':
      return t.rich('afterHandoverValue', {
        months: milestone.monthsAfterHandover ?? 0,
        ...richTags,
      });
    default:
      return t(milestone.timing);
  }
}
