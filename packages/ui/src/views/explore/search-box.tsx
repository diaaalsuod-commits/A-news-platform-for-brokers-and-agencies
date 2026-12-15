'use client';

import {
  SEARCH_MAX_LENGTH,
  SEARCH_MIN_LENGTH,
  type SearchResponse,
  searchResponseSchema,
} from '@reih/contracts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { type KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useApi, useErrorText } from '../../api/hooks';
import { localName } from '../../utils/names';
import { moveActive } from '../../view-models/explore-model';

export type ProjectSuggestion = SearchResponse['projects'][number];
export type CommunitySuggestion = SearchResponse['communities'][number];
export type DeveloperSuggestion = SearchResponse['developers'][number];

type Option =
  | { kind: 'project'; item: ProjectSuggestion }
  | { kind: 'community'; item: CommunitySuggestion }
  | { kind: 'developer'; item: DeveloperSuggestion };

/** Waits for a pause in typing before asking the API. */
const TYPING_PAUSE_MS = 200;

/**
 * FR-FLT-01: the search in the top bar (reference 05b). Suggestions come after 2 characters,
 * grouped Projects, Communities and Developers, as an ARIA combobox with a listbox: arrows move,
 * Enter picks, Esc closes (and then clears). An upcoming project shows Preliminary (BR-06, change
 * B). The page decides what a pick does (answer 3).
 */
export function SearchBox({
  onProject,
  onCommunity,
  onDeveloper,
}: {
  onProject: (project: ProjectSuggestion) => void;
  onCommunity: (community: CommunitySuggestion) => void;
  onDeveloper: (developer: DeveloperSuggestion) => void;
}) {
  const t = useTranslations('explore.search');
  const tExplore = useTranslations('explore');
  const locale = useLocale();
  const api = useApi();
  const errorText = useErrorText();
  const id = useId();
  const listId = `${id}-list`;
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const enabled = q.length >= SEARCH_MIN_LENGTH && q.length <= SEARCH_MAX_LENGTH;
  const search = useQuery({
    queryKey: ['explore', 'search', locale, q],
    queryFn: ({ signal }) =>
      api.get(`/search?q=${encodeURIComponent(q)}`, { schema: searchResponseSchema, signal }),
    enabled,
    placeholderData: keepPreviousData,
  });

  const typed = text.trim().length >= SEARCH_MIN_LENGTH;
  const data = typed ? search.data : undefined;
  const options: Option[] = useMemo(
    () =>
      data
        ? [
            ...data.projects.map((item) => ({ kind: 'project' as const, item })),
            ...data.communities.map((item) => ({ kind: 'community' as const, item })),
            ...data.developers.map((item) => ({ kind: 'developer' as const, item })),
          ]
        : [],
    [data],
  );

  useEffect(() => setActive(-1), [data]);

  const showList = open && typed && options.length > 0;
  const optionId = (index: number) => `${id}-option-${index}`;

  const pick = (option: Option) => {
    setOpen(false);
    setText('');
    setQ('');
    if (option.kind === 'project') onProject(option.item);
    else if (option.kind === 'community') onCommunity(option.item);
    else onDeveloper(option.item);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!typed) return;
      event.preventDefault();
      setOpen(true);
      if (options.length === 0) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((current) => moveActive(current, options.length, step));
      return;
    }
    if (event.key === 'Enter' && showList && active >= 0 && options[active]) {
      event.preventDefault();
      pick(options[active]);
      return;
    }
    if (event.key === 'Escape') {
      if (open && typed) {
        event.preventDefault();
        setOpen(false);
        setActive(-1);
      } else if (text) {
        event.preventDefault();
        setText('');
      }
    }
  };

  const groups: { kind: Option['kind']; label: string }[] = [
    { kind: 'project', label: t('projects') },
    { kind: 'community', label: t('communities') },
    { kind: 'developer', label: t('developers') },
  ];

  return (
    <div className="reih-search">
      <label className="reih-visually-hidden" htmlFor={`${id}-input`}>
        {t('label')}
      </label>
      <svg
        className="reih-search-icon"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M16 16l5 5" stroke="currentColor" strokeWidth="2" />
      </svg>
      <input
        ref={input}
        id={`${id}-input`}
        type="search"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={showList && active >= 0 ? optionId(active) : undefined}
        autoComplete="off"
        maxLength={SEARCH_MAX_LENGTH}
        placeholder={t('placeholder')}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      <div
        id={listId}
        role="listbox"
        aria-label={t('suggestions')}
        className="reih-suggestions"
        hidden={!showList}
      >
        {showList &&
          groups.map((group) => {
            const members = options
              .map((option, index) => ({ option, index }))
              .filter(({ option }) => option.kind === group.kind);
            if (members.length === 0) return null;
            return (
              <div key={group.kind} role="group" aria-labelledby={`${id}-${group.kind}`}>
                <div
                  id={`${id}-${group.kind}`}
                  role="presentation"
                  className="reih-suggestion-head"
                >
                  {group.label}
                </div>
                {members.map(({ option, index }) => (
                  <div
                    key={`${option.kind}-${option.item.id}`}
                    id={optionId(index)}
                    role="option"
                    aria-selected={index === active}
                    className="reih-suggestion"
                    // Keeps the focus in the box, so the click below still counts.
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => pick(option)}
                  >
                    <SuggestionText
                      option={option}
                      locale={locale}
                      preliminary={tExplore('preliminary')}
                    />
                  </div>
                ))}
              </div>
            );
          })}
      </div>
      {open && typed && !showList && (
        <div className="reih-suggestions reih-suggestions-note">
          {search.isError ? (
            <div role="alert">
              <p>{errorText(search.error)}</p>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => void search.refetch()}
              >
                {t('retry')}
              </button>
            </div>
          ) : search.isFetching || !data ? (
            <p role="status">{t('searching')}</p>
          ) : (
            <p role="status">{t('noMatch')}</p>
          )}
        </div>
      )}
    </div>
  );
}

function SuggestionText({
  option,
  locale,
  preliminary,
}: {
  option: Option;
  locale: string;
  preliminary: string;
}) {
  if (option.kind === 'project') {
    const { item } = option;
    return (
      <span>
        <span className="reih-suggestion-name">
          <bdi>{localName(item, locale)}</bdi>
          {item.stage === 'upcoming' && (
            <span className="reih-badge" data-tone="warning">
              {preliminary}
            </span>
          )}
        </span>
        <span className="reih-suggestion-meta">
          <bdi>{localName(item.developer, locale)}</bdi> ·{' '}
          <bdi>{localName(item.community, locale)}</bdi>
        </span>
      </span>
    );
  }
  if (option.kind === 'community') {
    return (
      <span className="reih-suggestion-name">
        <bdi>{localName(option.item, locale)}</bdi>
        <span className="reih-suggestion-meta">
          , <bdi>{localName(option.item.emirate, locale)}</bdi>
        </span>
      </span>
    );
  }
  return (
    <span className="reih-suggestion-name">
      <bdi>{localName(option.item, locale)}</bdi>
    </span>
  );
}
