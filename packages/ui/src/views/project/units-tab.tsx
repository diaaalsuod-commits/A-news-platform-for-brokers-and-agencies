'use client';

import type { ProjectCard, UnitGroup } from '@reih/contracts';
import { useLocale, useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Link } from '../../navigation';
import { LoadState } from '../../components/shell';
import { richTags } from '../../components/text';
import type { DisplayPrefs } from '../../view-models/explore-model';
import { Price } from './price';
import { formatAmount, groupSearch } from '../../view-models/project-model';
import { UnitCard } from './unit-card';
import { ListRate, UnitPrice, UnitSummary } from './unit-parts';
import { useProjectUnits } from '../../hooks/use-project-card';

/**
 * FR-UNT-01 (reference 06): the units by layout, each group with the count and the lowest price of
 * its available units. An open group lists its first available units, and a unit opens its card here.
 */
export function UnitsTab({
  card,
  prefs,
  open,
  onOpen,
  unitId,
  onUnit,
  onContact,
}: {
  card: ProjectCard;
  prefs: DisplayPrefs;
  /** The open groups, kept by the card so that another tab or a unit card does not close them. */
  open: readonly string[];
  onOpen: (layoutIds: string[]) => void;
  unitId: string | null;
  onUnit: (unitId: string | null) => void;
  onContact?: () => void;
}) {
  const t = useTranslations('project.units');
  const list = useRef<HTMLDivElement>(null);
  /** The unit whose card was closed: its row takes the focus again. */
  const backTo = useRef<string | null>(null);
  /** A unit chosen here takes the focus; a card that comes back with the page does not. */
  const [chosen, setChosen] = useState(false);

  useEffect(() => {
    if (unitId !== null || backTo.current === null) return;
    const row = list.current?.querySelector<HTMLElement>(`[data-unit-id="${backTo.current}"]`);
    backTo.current = null;
    (row ?? list.current)?.focus();
  }, [unitId]);

  if (unitId !== null) {
    return (
      <>
        <button
          type="button"
          className="reih-link-button reih-back-to-units"
          onClick={() => {
            backTo.current = unitId;
            onUnit(null);
          }}
        >
          {t('backToUnits')}
        </button>
        <UnitCard
          key={unitId}
          projectId={card.id}
          unitId={unitId}
          prefs={prefs}
          takeFocus={chosen}
          onContact={onContact}
        />
      </>
    );
  }
  if (card.unitGroups.length === 0) {
    return (
      <p role="status" className="reih-muted">
        {t('empty')}
      </p>
    );
  }
  return (
    <div ref={list} tabIndex={-1} className="reih-groups">
      <ListRate rate={card.rate} />
      {card.unitGroups.map((group) => {
        const id = group.layout.id;
        const expanded = open.includes(id);
        return (
          <Group
            key={id}
            group={group}
            expanded={expanded}
            onToggle={() => onOpen(expanded ? open.filter((item) => item !== id) : [...open, id])}
          >
            <GroupUnits
              projectId={card.id}
              layoutId={id}
              prefs={prefs}
              onUnit={(unit) => {
                setChosen(true);
                onUnit(unit);
              }}
            />
          </Group>
        );
      })}
      <p className="reih-groups-more">
        <Link href={`/projects/${card.id}/units`}>{t('openFullList')}</Link>
      </p>
    </div>
  );
}

function Group({
  group,
  expanded,
  onToggle,
  children,
}: {
  group: UnitGroup;
  expanded: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const t = useTranslations('project.units');
  const locale = useLocale();
  const listId = useId();
  return (
    <section>
      <h3 className="reih-group-title">
        <button
          type="button"
          className="reih-group"
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={onToggle}
        >
          <span className="reih-group-name">
            <bdi>{group.layout.name}</bdi>
          </span>
          <span className="reih-group-summary">
            <span>
              {t.rich('groupCount', {
                count: formatAmount(String(group.availableUnits), locale),
                ...richTags,
              })}
            </span>
            {group.lowestPrice && (
              <span>
                {t.rich('groupFrom', { price: () => <Price key="p" value={group.lowestPrice!} /> })}
              </span>
            )}
          </span>
        </button>
      </h3>
      <div id={listId} hidden={!expanded}>
        {expanded && children}
      </div>
    </section>
  );
}

function GroupUnits({
  projectId,
  layoutId,
  prefs,
  onUnit,
}: {
  projectId: string;
  layoutId: string;
  prefs: DisplayPrefs;
  onUnit: (unitId: string) => void;
}) {
  const t = useTranslations('project.units');
  const locale = useLocale();
  const units = useProjectUnits(projectId, groupSearch(layoutId), prefs);
  const box = useRef<HTMLDivElement>(null);
  const data = units.data;
  return (
    <div ref={box} tabIndex={-1} className="reih-group-units">
      <LoadState
        pending={units.isPending}
        error={data ? null : units.error}
        onRetry={() => {
          box.current?.focus();
          void units.refetch();
        }}
      >
        {data && data.items.length === 0 ? (
          <p className="reih-muted">{t('noneInGroup')}</p>
        ) : (
          data && (
            <>
              <ul>
                {data.items.map((unit) => (
                  <li key={unit.id}>
                    <button
                      type="button"
                      className="reih-unit-row"
                      data-unit-id={unit.id}
                      onClick={() => onUnit(unit.id)}
                    >
                      <span>
                        <b>{t.rich('unit', { number: unit.unitNumber, ...richTags })}</b>
                        <span className="reih-unit-row-note">
                          <UnitSummary unit={unit} areaUnit={data.areaUnit} />
                        </span>
                      </span>
                      <span className="reih-unit-row-price">
                        <UnitPrice price={unit.price} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {data.total > data.items.length && (
                <p className="reih-hint">
                  {t.rich('firstOf', {
                    shown: formatAmount(String(data.items.length), locale),
                    total: formatAmount(String(data.total), locale),
                    ...richTags,
                  })}
                </p>
              )}
            </>
          )
        )}
      </LoadState>
    </div>
  );
}
