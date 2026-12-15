'use client';

import type { AmenityGroup } from '@reih/contracts';
import { useLocale, useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Ltr } from '../../components/text';
import { formatAmount } from '../../view-models/project-model';

/** FR-PRJ-04 (reference 06): the project's amenities by category, in groups that open and close. */
export function AmenitiesTab({ groups }: { groups: readonly AmenityGroup[] }) {
  const t = useTranslations('project.amenities');
  const locale = useLocale();
  const base = useId();
  // The first group is open, so the tab shows something at once.
  const [open, setOpen] = useState<readonly string[]>(() =>
    groups.slice(0, 1).map((group) => group.id),
  );
  if (groups.length === 0) {
    return (
      <p role="status" className="reih-muted">
        {t('empty')}
      </p>
    );
  }
  return groups.map((group) => {
    const expanded = open.includes(group.id);
    const listId = `${base}-${group.id}`;
    return (
      <section key={group.id}>
        <h3 className="reih-group-title">
          <button
            type="button"
            className="reih-group"
            aria-expanded={expanded}
            aria-controls={listId}
            onClick={() =>
              setOpen(expanded ? open.filter((id) => id !== group.id) : [...open, group.id])
            }
          >
            <span className="reih-group-name">
              <bdi>{group.name}</bdi>
            </span>
            <span className="reih-group-summary">
              <Ltr>{formatAmount(String(group.amenities.length), locale)}</Ltr>
            </span>
          </button>
        </h3>
        <ul id={listId} hidden={!expanded} className="reih-amenities">
          {group.amenities.map((amenity) => (
            <li key={amenity.id} className="reih-badge">
              <bdi>{amenity.name}</bdi>
            </li>
          ))}
        </ul>
      </section>
    );
  });
}
