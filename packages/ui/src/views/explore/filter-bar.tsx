'use client';

import {
  type AppliedPriceFilter,
  BASE_CURRENCY,
  type MapFilterOptionsResponse,
  mapProjectsCountResponseSchema,
  projectStageValues,
} from '@reih/contracts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useApi, useErrorText } from '../../api/hooks';
import { Dialog } from '../../components/dialog';
import { groupWhole } from '../../utils/decimal';
import { marketToday } from '../../utils/format';
import { localName } from '../../utils/names';
import { useDates } from '../../components/dates';
import { Popover } from '../../components/popover';
import { richTags } from '../../components/text';
import {
  activeCount,
  clearGroup,
  type DisplayPrefs,
  EMPTY_FILTERS,
  type ExploreFilters,
  FILTER_GROUPS,
  type FilterGroup,
  type FilterIssues,
  filterIssues,
  filterSearch,
  type FilterTag,
  filterTags,
  groupAmount,
  groupCount,
  removeTag,
  tagKey,
  toggleDistrict,
  toggled,
  toggleGovernorate,
} from '../../view-models/explore-model';

type Options = MapFilterOptionsResponse;

/** A text with tags as one element: a button puts a gap between its parts, also around a number. */
const oneElement = (text: ReactNode) => <span>{text}</span>;

/** The filter options as lookups by id, for the tags' names. */
function useLookups(options: Options | undefined) {
  return useMemo(() => {
    const governorates = new Map(options?.governorates.map((item) => [item.id, item]));
    const districts = new Map(
      options?.governorates.flatMap((governorate) =>
        governorate.districts.map((item) => [item.id, item] as const),
      ),
    );
    return {
      governorates,
      districts,
      developers: new Map(options?.developers.map((item) => [item.id, item])),
      propertyTypes: new Map(options?.propertyTypes.map((item) => [item.id, item])),
      layouts: new Map(options?.layouts.map((item) => [item.id, item])),
    };
  }, [options]);
}

/**
 * FR-FLT-09: "Show N projects" in a popover, for the choices not applied yet: GET /map/projects/count
 * for the box on screen, a moment after the last change. Nothing is asked while a value is refused.
 */
function useDraftCount(
  bbox: string | null,
  draft: ExploreFilters,
  prefs: DisplayPrefs,
  active: boolean,
) {
  const api = useApi();
  const valid = Object.keys(filterIssues(draft, prefs)).length === 0;
  const search = filterSearch(draft, prefs);
  const [settled, setSettled] = useState(search);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(search), 250);
    return () => clearTimeout(timer);
  }, [search]);
  const count = useQuery({
    queryKey: ['explore', 'count', bbox, settled],
    queryFn: ({ signal }) =>
      api.get(
        `/map/projects/count?bbox=${encodeURIComponent(bbox!)}${settled ? `&${settled}` : ''}`,
        {
          schema: mapProjectsCountResponseSchema,
          signal,
        },
      ),
    enabled: active && valid && bbox !== null,
    placeholderData: keepPreviousData,
  });
  return { total: valid ? count.data?.total : undefined, valid, error: count.error };
}

/**
 * FR-FLT-02 to FR-FLT-07, FR-FLT-09: the filter chips with their popovers, the removable tags,
 * Clear all and the number of matching projects (reference 05 and 05b). On a phone one "Filters"
 * button opens every group in a full-screen sheet (reference 06b, NFR-07).
 */
export function FilterBar({
  filters,
  onChange,
  options,
  optionsError,
  onRetryOptions,
  prefs,
  bbox,
  total,
  priceFilter,
}: {
  filters: ExploreFilters;
  onChange: (filters: ExploreFilters) => void;
  options: Options | undefined;
  optionsError: unknown;
  onRetryOptions: () => void;
  prefs: DisplayPrefs;
  bbox: string | null;
  total: number | undefined;
  priceFilter: AppliedPriceFilter | null | undefined;
}) {
  const t = useTranslations('explore.filters');
  const tExplore = useTranslations('explore');
  const [openGroup, setOpenGroup] = useState<FilterGroup | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const tags = filterTags(filters);
  const count = activeCount(filters);
  const editor = { options, optionsError, onRetryOptions, prefs };

  return (
    <div className="reih-filterbar">
      <button
        type="button"
        className="reih-filters-button"
        aria-haspopup="dialog"
        onClick={() => setSheetOpen(true)}
      >
        {count > 0 ? oneElement(t.rich('allWithCount', { count, ...richTags })) : t('all')}
      </button>
      <div className="reih-chips" role="group" aria-label={t('label')}>
        {FILTER_GROUPS.map((group) => (
          <FilterChip
            key={group}
            group={group}
            filters={filters}
            open={openGroup === group}
            onOpen={(open) => setOpenGroup(open ? group : null)}
            onApply={(next) => {
              onChange(next);
              setOpenGroup(null);
            }}
            bbox={bbox}
            {...editor}
          />
        ))}
      </div>
      {tags.length > 0 && (
        <div className="reih-tags">
          <span className="reih-tags-rule" aria-hidden="true" />
          <ul className="reih-tag-list" aria-label={t('applied')}>
            {tags.map((tag) => (
              <li key={tagKey(tag)}>
                <TagButton
                  tag={tag}
                  filters={filters}
                  options={options}
                  prefs={prefs}
                  priceFilter={priceFilter}
                  onRemove={() => onChange(removeTag(filters, tag))}
                />
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="reih-link-button"
            onClick={() => onChange(EMPTY_FILTERS)}
          >
            {t('clearAll')}
          </button>
        </div>
      )}
      <p className="reih-explore-count">
        {total === undefined
          ? null
          : tExplore.rich('count', {
              count: total,
              ltr: (chunks) => (
                <b>
                  <bdi dir="ltr">{chunks}</bdi>
                </b>
              ),
            })}
      </p>
      <FilterSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        filters={filters}
        onApply={(next) => {
          onChange(next);
          setSheetOpen(false);
        }}
        bbox={bbox}
        {...editor}
      />
    </div>
  );
}

interface EditorProps {
  options: Options | undefined;
  optionsError: unknown;
  onRetryOptions: () => void;
  prefs: DisplayPrefs;
}

/** One chip and its popover: the choices are a draft until "Show N projects" applies them. */
function FilterChip({
  group,
  filters,
  open,
  onOpen,
  onApply,
  bbox,
  ...editor
}: EditorProps & {
  group: FilterGroup;
  filters: ExploreFilters;
  open: boolean;
  onOpen: (open: boolean) => void;
  onApply: (filters: ExploreFilters) => void;
  bbox: string | null;
}) {
  const t = useTranslations('explore.filters');
  const anchor = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState(filters);
  const count = groupCount(filters, group);
  const draftCount = useDraftCount(bbox, draft, editor.prefs, open);
  const issues = filterIssues(draft, editor.prefs);

  useEffect(() => {
    if (open) setDraft(filters);
    // The draft starts from the applied filters each time the popover opens.
  }, [open]);

  return (
    <span className="reih-chip-wrap">
      <button
        ref={anchor}
        type="button"
        className="reih-chip"
        data-on={count > 0 ? 'true' : undefined}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => onOpen(!open)}
      >
        {count > 0
          ? oneElement(t.rich('chipWithCount', { name: t(`group.${group}`), count, ...richTags }))
          : t(`group.${group}`)}
      </button>
      <Popover
        open={open}
        onClose={() => onOpen(false)}
        anchor={anchor}
        label={t(`dialog.${group}`)}
      >
        <div className="reih-popover-head">
          <h2>{t(`group.${group}`)}</h2>
          <button
            type="button"
            className="reih-link-button"
            onClick={() => setDraft(clearGroup(draft, group))}
          >
            {t('clear')}
          </button>
        </div>
        <GroupEditor group={group} draft={draft} onDraft={setDraft} issues={issues} {...editor} />
        <div className="reih-popover-foot">
          <button
            type="button"
            className="reih-primary"
            disabled={!draftCount.valid}
            onClick={() => onApply(draft)}
          >
            {draftCount.total === undefined
              ? t('show')
              : oneElement(t.rich('showCount', { count: draftCount.total, ...richTags }))}
          </button>
        </div>
      </Popover>
    </span>
  );
}

/** NFR-07: every group in one full-screen sheet on a phone (reference 06b). */
function FilterSheet({
  open,
  onClose,
  filters,
  onApply,
  bbox,
  ...editor
}: EditorProps & {
  open: boolean;
  onClose: () => void;
  filters: ExploreFilters;
  onApply: (filters: ExploreFilters) => void;
  bbox: string | null;
}) {
  const t = useTranslations('explore.filters');
  const [draft, setDraft] = useState(filters);
  const draftCount = useDraftCount(bbox, draft, editor.prefs, open);
  const issues = filterIssues(draft, editor.prefs);

  useEffect(() => {
    if (open) setDraft(filters);
  }, [open]);

  return (
    <Dialog open={open} onClose={onClose} title={t('sheetTitle')} sheet>
      <div className="reih-sheet-groups">
        {FILTER_GROUPS.map((group) => (
          <section key={group} className="reih-sheet-group" aria-labelledby={`sheet-${group}`}>
            <h3 id={`sheet-${group}`}>{t(`group.${group}`)}</h3>
            <GroupEditor
              group={group}
              draft={draft}
              onDraft={setDraft}
              issues={issues}
              {...editor}
            />
          </section>
        ))}
      </div>
      <div className="reih-actions reih-sheet-foot">
        <button
          type="button"
          className="reih-primary"
          disabled={!draftCount.valid}
          onClick={() => onApply(draft)}
        >
          {draftCount.total === undefined
            ? t('show')
            : oneElement(t.rich('showCount', { count: draftCount.total, ...richTags }))}
        </button>
        <button type="button" onClick={() => setDraft(EMPTY_FILTERS)}>
          {t('clearAll')}
        </button>
      </div>
    </Dialog>
  );
}

/** The fields of one group, the same in a popover and in the phone sheet. */
function GroupEditor({
  group,
  draft,
  onDraft,
  issues,
  options,
  optionsError,
  onRetryOptions,
  prefs,
}: EditorProps & {
  group: FilterGroup;
  draft: ExploreFilters;
  onDraft: (filters: ExploreFilters) => void;
  issues: FilterIssues;
}) {
  const t = useTranslations('explore.filters');
  const errorText = useErrorText();
  const needsOptions = group === 'location' || group === 'developer' || group === 'unit';
  if (needsOptions && !options) {
    return optionsError ? (
      <div role="alert" className="reih-alert" data-tone="error">
        <p>{errorText(optionsError)}</p>
        <button type="button" onClick={onRetryOptions}>
          {t('retry')}
        </button>
      </div>
    ) : (
      <p role="status" className="reih-muted">
        {t('loadingOptions')}
      </p>
    );
  }
  switch (group) {
    case 'location':
      return <LocationEditor draft={draft} onDraft={onDraft} options={options!} />;
    case 'developer':
      return <DeveloperEditor draft={draft} onDraft={onDraft} options={options!} />;
    case 'price':
      return <PriceEditor draft={draft} onDraft={onDraft} issues={issues} prefs={prefs} />;
    case 'handover':
      return <HandoverEditor draft={draft} onDraft={onDraft} issues={issues} />;
    case 'stage':
      return <StageEditor draft={draft} onDraft={onDraft} />;
    case 'unit':
      return <UnitEditor draft={draft} onDraft={onDraft} issues={issues} options={options!} />;
  }
}

/** Case-insensitive match on either name, for the search fields inside the popovers. */
const matches = (item: { nameAr: string; nameEn: string }, text: string) => {
  const needle = text.trim().toLocaleLowerCase();
  return (
    !needle || item.nameEn.toLocaleLowerCase().includes(needle) || item.nameAr.includes(text.trim())
  );
};

function Check({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (on: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="reih-check">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>{children}</span>
    </label>
  );
}

/** FR-FLT-02, FR-LOC-04: governorates, then their districts; the country is Syria. */
function LocationEditor({
  draft,
  onDraft,
  options,
}: {
  draft: ExploreFilters;
  onDraft: (f: ExploreFilters) => void;
  options: Options;
}) {
  const t = useTranslations('explore.filters');
  const locale = useLocale();
  const [find, setFind] = useState<Record<string, string>>({});
  return (
    <div className="reih-filter-fields">
      <p className="reih-hint">{t('locationHint')}</p>
      {options.governorates.map((governorate) => {
        const chosen = draft.location.find((item) => item.governorateId === governorate.id);
        const text = find[governorate.id] ?? '';
        return (
          <div key={governorate.id} className="reih-check-group">
            <Check
              checked={chosen !== undefined}
              onChange={(on) =>
                onDraft({
                  ...draft,
                  location: toggleGovernorate(draft.location, governorate.id, on),
                })
              }
            >
              <bdi>{localName(governorate, locale)}</bdi>
            </Check>
            {chosen && governorate.districts.length > 0 && (
              <div className="reih-check-nested">
                {governorate.districts.length > 6 && (
                  <input
                    type="search"
                    className="reih-filter-find"
                    aria-label={t('findDistrict', { governorate: localName(governorate, locale) })}
                    placeholder={t('findDistrictPlaceholder')}
                    value={text}
                    onChange={(event) => setFind({ ...find, [governorate.id]: event.target.value })}
                  />
                )}
                {governorate.districts
                  .filter((district) => matches(district, text))
                  .map((district) => (
                    <Check
                      key={district.id}
                      checked={chosen.districtIds.includes(district.id)}
                      onChange={(on) =>
                        onDraft({
                          ...draft,
                          location: toggleDistrict(draft.location, governorate.id, district.id, on),
                        })
                      }
                    >
                      <bdi>{localName(district, locale)}</bdi>
                    </Check>
                  ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** FR-FLT-03: a searchable list of developers with published projects. */
function DeveloperEditor({
  draft,
  onDraft,
  options,
}: {
  draft: ExploreFilters;
  onDraft: (f: ExploreFilters) => void;
  options: Options;
}) {
  const t = useTranslations('explore.filters');
  const locale = useLocale();
  const [text, setText] = useState('');
  const shown = options.developers.filter((developer) => matches(developer, text));
  return (
    <div className="reih-filter-fields">
      <input
        type="search"
        className="reih-filter-find"
        aria-label={t('findDeveloper')}
        placeholder={t('findDeveloper')}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <div className="reih-check-scroll">
        {shown.map((developer) => (
          <Check
            key={developer.id}
            checked={draft.developerIds.includes(developer.id)}
            onChange={(on) =>
              onDraft({ ...draft, developerIds: toggled(draft.developerIds, developer.id, on) })
            }
          >
            <bdi>{localName(developer, locale)}</bdi>
          </Check>
        ))}
        {shown.length === 0 && <p className="reih-muted">{t('noDeveloper')}</p>}
      </div>
    </div>
  );
}

/** A min and max pair (price, internal area) with the contracts' messages under each field. */
function RangeFields({
  minLabel,
  maxLabel,
  min,
  max,
  onMin,
  onMax,
  minIssue,
  maxIssue,
  hint,
}: {
  minLabel: string;
  maxLabel: string;
  min: string;
  max: string;
  onMin: (value: string) => void;
  onMax: (value: string) => void;
  minIssue?: string;
  maxIssue?: string;
  hint?: ReactNode;
}) {
  const t = useTranslations('explore.filters');
  const id = useId();
  const field = (
    key: 'min' | 'max',
    label: string,
    value: string,
    onValue: (value: string) => void,
    issue?: string,
  ) => (
    <div className="reih-field" data-invalid={issue ? 'true' : undefined}>
      <label htmlFor={`${id}-${key}`}>{label}</label>
      <input
        id={`${id}-${key}`}
        inputMode="decimal"
        dir="ltr"
        value={value}
        aria-invalid={issue ? true : undefined}
        aria-describedby={issue ? `${id}-${key}-error` : undefined}
        onChange={(event) => onValue(event.target.value)}
      />
      {issue && (
        <p id={`${id}-${key}-error`} className="reih-field-error">
          {t(`issue.${issue}`)}
        </p>
      )}
    </div>
  );
  return (
    <div className="reih-filter-fields">
      <div className="reih-field-pair">
        {field('min', minLabel, min, onMin, minIssue)}
        {field('max', maxLabel, max, onMax, maxIssue)}
      </div>
      {hint && <p className="reih-hint">{hint}</p>}
    </div>
  );
}

/** FR-FLT-04, BR-03: in the display currency; the server converts to SYP at the latest rate. */
function PriceEditor({
  draft,
  onDraft,
  issues,
  prefs,
}: {
  draft: ExploreFilters;
  onDraft: (f: ExploreFilters) => void;
  issues: FilterIssues;
  prefs: DisplayPrefs;
}) {
  const t = useTranslations('explore.filters');
  const currency = useCurrencyLabel(prefs.currency);
  return (
    <RangeFields
      minLabel={t('priceMin', { currency })}
      maxLabel={t('priceMax', { currency })}
      min={draft.priceMin}
      max={draft.priceMax}
      onMin={(priceMin) => onDraft({ ...draft, priceMin })}
      onMax={(priceMax) => onDraft({ ...draft, priceMax })}
      minIssue={issues.priceMin}
      maxIssue={issues.priceMax}
      hint={
        prefs.currency === BASE_CURRENCY ? t('priceHintSyp') : t('priceHintConverted', { currency })
      }
    />
  );
}

/** The currency's short name: the base currency by its message (reference 05-map-ar); others by code. */
export function useCurrencyLabel(code: string): string {
  const t = useTranslations('explore');
  return code === BASE_CURRENCY ? t('syp') : code;
}

/** The quarters a handover can be picked from: two years back to eight ahead (Syria calendar). */
function quarterChoices(): string[] {
  const year = Number(marketToday().slice(0, 4));
  const choices: string[] = [];
  for (let value = year - 2; value <= year + 8; value += 1) {
    for (let quarter = 1; quarter <= 4; quarter += 1) choices.push(`${value}Q${quarter}`);
  }
  return choices;
}

/** FR-FLT-05, BR-05: from and to quarters of the expected handover, and Ready (OR-ed, answer 4). */
function HandoverEditor({
  draft,
  onDraft,
  issues,
}: {
  draft: ExploreFilters;
  onDraft: (f: ExploreFilters) => void;
  issues: FilterIssues;
}) {
  const t = useTranslations('explore.filters');
  const id = useId();
  const dates = useDates();
  const choices = useMemo(quarterChoices, []);
  const select = (key: 'handoverFrom' | 'handoverTo', label: string, issue?: string) => (
    <div className="reih-field" data-invalid={issue ? 'true' : undefined}>
      <label htmlFor={`${id}-${key}`}>{label}</label>
      <select
        id={`${id}-${key}`}
        value={draft[key]}
        aria-invalid={issue ? true : undefined}
        aria-describedby={issue ? `${id}-${key}-error` : undefined}
        onChange={(event) => onDraft({ ...draft, [key]: event.target.value })}
      >
        <option value="">{t('anyQuarter')}</option>
        {/* Keeps a saved value that is now out of the list. */}
        {draft[key] && !choices.includes(draft[key]) && (
          <option value={draft[key]}>{dates.quarter(quarterOf(draft[key]))}</option>
        )}
        {choices.map((value) => (
          <option key={value} value={value}>
            {dates.quarter(quarterOf(value))}
          </option>
        ))}
      </select>
      {issue && (
        <p id={`${id}-${key}-error`} className="reih-field-error">
          {t(`issue.${issue}`)}
        </p>
      )}
    </div>
  );
  return (
    <div className="reih-filter-fields">
      <div className="reih-field-pair">
        {select('handoverFrom', t('handoverFrom'))}
        {select('handoverTo', t('handoverTo'), issues.handoverTo)}
      </div>
      <Check checked={draft.ready} onChange={(ready) => onDraft({ ...draft, ready })}>
        {t('ready')}
      </Check>
      <p className="reih-hint">{t('handoverHint')}</p>
    </div>
  );
}

/** The quarter and year of a filter value such as "2027Q1". */
const quarterOf = (value: string) => ({
  quarter: Number(value.slice(5)),
  year: Number(value.slice(0, 4)),
});

/** FR-FLT-06: the three stages; upcoming carries Preliminary (BR-06). */
function StageEditor({
  draft,
  onDraft,
}: {
  draft: ExploreFilters;
  onDraft: (f: ExploreFilters) => void;
}) {
  const tStage = useTranslations('content.projects.stage');
  const tExplore = useTranslations('explore');
  return (
    <div className="reih-filter-fields">
      {projectStageValues.map((stage) => (
        <Check
          key={stage}
          checked={draft.stages.includes(stage)}
          onChange={(on) => onDraft({ ...draft, stages: toggled(draft.stages, stage, on) })}
        >
          {tStage(stage)}
          {stage === 'upcoming' && (
            <span className="reih-badge" data-tone="warning">
              {tExplore('preliminary')}
            </span>
          )}
        </Check>
      ))}
    </div>
  );
}

/** FR-FLT-07, BR-09: property type, layout and internal area (answer 5), matched by one unit. */
function UnitEditor({
  draft,
  onDraft,
  issues,
  options,
}: {
  draft: ExploreFilters;
  onDraft: (f: ExploreFilters) => void;
  issues: FilterIssues;
  options: Options;
}) {
  const t = useTranslations('explore.filters');
  const tUnits = useTranslations('units');
  const locale = useLocale();
  const unit = tUnits('sqm');
  const layouts = [...options.layouts].sort((a, b) => a.bedrooms - b.bedrooms);
  return (
    <div className="reih-filter-fields">
      <fieldset className="reih-plain-fieldset">
        <legend>{t('propertyType')}</legend>
        {options.propertyTypes.map((type) => (
          <Check
            key={type.id}
            checked={draft.propertyTypeIds.includes(type.id)}
            onChange={(on) =>
              onDraft({ ...draft, propertyTypeIds: toggled(draft.propertyTypeIds, type.id, on) })
            }
          >
            <bdi>{localName(type, locale)}</bdi>
          </Check>
        ))}
      </fieldset>
      <fieldset className="reih-plain-fieldset">
        <legend>{t('layout')}</legend>
        <div className="reih-check-row">
          {layouts.map((layout) => (
            <Check
              key={layout.id}
              checked={draft.layoutIds.includes(layout.id)}
              onChange={(on) =>
                onDraft({ ...draft, layoutIds: toggled(draft.layoutIds, layout.id, on) })
              }
            >
              <bdi>{localName(layout, locale)}</bdi>
            </Check>
          ))}
        </div>
      </fieldset>
      <RangeFields
        minLabel={t('sizeMin', { unit })}
        maxLabel={t('sizeMax', { unit })}
        min={draft.sizeMin}
        max={draft.sizeMax}
        onMin={(sizeMin) => onDraft({ ...draft, sizeMin })}
        onMax={(sizeMax) => onDraft({ ...draft, sizeMax })}
        minIssue={issues.sizeMin}
        maxIssue={issues.sizeMax}
        hint={t('sizeHint')}
      />
    </div>
  );
}

/** A removable tag: its text, and "Remove …" for screen readers. */
function TagButton({
  tag,
  filters,
  options,
  prefs,
  priceFilter,
  onRemove,
}: {
  tag: FilterTag;
  filters: ExploreFilters;
  options: Options | undefined;
  prefs: DisplayPrefs;
  priceFilter: AppliedPriceFilter | null | undefined;
  onRemove: () => void;
}) {
  const t = useTranslations('explore.filters');
  const dates = useDates();
  const tStage = useTranslations('content.projects.stage');
  const tUnits = useTranslations('units');
  const locale = useLocale();
  const lookups = useLookups(options);
  const currency = useCurrencyLabel(prefs.currency);
  const name = (item: { nameAr: string; nameEn: string } | undefined) =>
    item ? localName(item, locale) : '…';

  let label: ReactNode;
  let plain: string;
  switch (tag.kind) {
    case 'governorate':
      plain = name(lookups.governorates.get(tag.governorateId));
      label = <bdi>{plain}</bdi>;
      break;
    case 'district':
      plain = name(lookups.districts.get(tag.districtId));
      label = <bdi>{plain}</bdi>;
      break;
    case 'developer':
      plain = name(lookups.developers.get(tag.id));
      label = <bdi>{plain}</bdi>;
      break;
    case 'propertyType':
      plain = name(lookups.propertyTypes.get(tag.id));
      label = <bdi>{plain}</bdi>;
      break;
    case 'layout':
      plain = name(lookups.layouts.get(tag.id));
      label = <bdi>{plain}</bdi>;
      break;
    case 'stage':
      plain = tStage(tag.stage);
      label = plain;
      break;
    case 'ready':
      plain = t('ready');
      label = plain;
      break;
    case 'handover': {
      const values = {
        from: dates.quarter(quarterOf(filters.handoverFrom)),
        to: dates.quarter(quarterOf(filters.handoverTo)),
      };
      const key =
        filters.handoverFrom && filters.handoverTo
          ? 'handoverTag'
          : filters.handoverFrom
            ? 'handoverTagFrom'
            : 'handoverTagTo';
      plain = t(`${key}Plain`, values);
      label = t.rich(key, { ...values, ...richTags });
      break;
    }
    case 'size': {
      const values = {
        min: groupAmount(filters.sizeMin),
        max: groupAmount(filters.sizeMax),
        unit: tUnits('sqm'),
      };
      const key =
        filters.sizeMin.trim() && filters.sizeMax.trim()
          ? 'sizeTag'
          : filters.sizeMin.trim()
            ? 'sizeTagMin'
            : 'sizeTagMax';
      plain = t(`${key}Plain`, values);
      label = t.rich(key, { ...values, ...richTags });
      break;
    }
    case 'price': {
      const values = {
        min: groupAmount(filters.priceMin),
        max: groupAmount(filters.priceMax),
        currency,
      };
      const key =
        filters.priceMin.trim() && filters.priceMax.trim()
          ? 'priceTag'
          : filters.priceMin.trim()
            ? 'priceTagMin'
            : 'priceTagMax';
      plain = t(`${key}Plain`, values);
      // FR-LOC-01: a price typed in another currency shows the SYP range (whole pounds) and the rate's date.
      const converted =
        priceFilter && priceFilter.currency === prefs.currency
          ? t.rich('priceTagSyp', {
              min: priceFilter.minSyp ? groupWhole(priceFilter.minSyp) : '—',
              max: priceFilter.maxSyp ? groupWhole(priceFilter.maxSyp) : '—',
              syp: t('sypShort'),
              date: dates.day(priceFilter.effectiveDate),
              ...richTags,
            })
          : null;
      label = (
        <>
          {t.rich(key, { ...values, ...richTags })}
          {converted && <span className="reih-tag-note"> {converted}</span>}
        </>
      );
      break;
    }
  }
  return (
    <button
      type="button"
      className="reih-tag"
      aria-label={t('remove', { name: plain })}
      onClick={onRemove}
    >
      <span>{label}</span>
      <span aria-hidden="true">✕</span>
    </button>
  );
}
