'use client';

import type { AssistantItem, AssistantMap, AssistantResponse } from '@reih/contracts';
import { useTranslations } from 'next-intl';
import type { Ref } from 'react';
import { richTags } from '../../components/text';
import { fitsMap } from '../../view-models/assistant-model';
import type { DisplayPrefs } from '../../view-models/explore-model';
import { ListRate } from '../project/unit-parts';
import { AssistantFigures } from './assistant-figures';
import { AssistantUnit } from './assistant-unit';

/** Where the links of an answer lead: the project card and the map belong to the map explorer. */
export interface AssistantLinks {
  onUnit: (item: AssistantItem) => void;
  onProject: (project: { id: string; name: string }, tab: 'information' | 'seller') => void;
  onMap: (map: AssistantMap) => void;
}

/** One answer: the short text, then its units as cards, then what can be done with them (BR-17). */
export function AssistantAnswer({
  answer,
  prefs,
  links,
  textRef,
  onOption,
}: {
  answer: AssistantResponse;
  prefs: DisplayPrefs;
  links: AssistantLinks;
  textRef: Ref<HTMLParagraphElement>;
  /** FR-AIA-05: null when the question is no longer the last one, so its options count no more. */
  onOption: ((option: { id: string; name: string }) => void) | null;
}) {
  const t = useTranslations('assistantPanel');
  const { items, total, options, project, map, notes, data } = answer;
  const outside = answer.kind === 'ALTERNATIVES';
  return (
    <div className="reih-assistant-answer">
      {/* The numbers and names inside have Unicode isolates, the text form of <bdi>. */}
      <p ref={textRef} tabIndex={-1} className="reih-assistant-text">
        {answer.displayText}
      </p>
      {answer.general && <p className="reih-assistant-general">{t('general')}</p>}
      {notes.length > 0 && (
        <ul className="reih-assistant-notes" aria-label={t('notes')}>
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
      {options.length > 0 && (
        <div className="reih-assistant-actions" role="group" aria-label={t('options')}>
          {options.map((option) => (
            <button
              key={option.id}
              type="button"
              disabled={onOption === null}
              onClick={() => onOption?.(option)}
            >
              <bdi>{option.name}</bdi>
            </button>
          ))}
        </div>
      )}
      {data && (
        <>
          <ListRate rate={answer.rate} />
          <AssistantFigures
            data={data}
            onProject={(found) => links.onProject(found, 'information')}
          />
        </>
      )}
      {items.length > 0 && (
        <>
          {total > items.length && (
            <p className="reih-small reih-muted">
              {t.rich('firstOf', { shown: items.length, total, ...richTags })}
            </p>
          )}
          <ListRate rate={answer.rate} />
          <ul
            className="reih-assistant-units"
            aria-label={outside ? t('alternatives') : t('units')}
          >
            {items.map((item) => (
              <AssistantUnit
                key={item.unitId}
                item={item}
                outside={outside}
                onUnit={() => links.onUnit(item)}
                onContact={() => links.onProject(item.project, 'seller')}
              />
            ))}
          </ul>
          {map && fitsMap(map, prefs) && (
            <button type="button" className="reih-primary" onClick={() => links.onMap(map)}>
              <span>{t.rich('showOnMap', { count: total, ...richTags })}</span>
            </button>
          )}
        </>
      )}
      {project && (
        <div className="reih-assistant-actions">
          <button type="button" onClick={() => links.onProject(project, 'information')}>
            {t('openProject')}
          </button>
          <button type="button" onClick={() => links.onProject(project, 'seller')}>
            {t('contact')}
          </button>
        </div>
      )}
    </div>
  );
}
