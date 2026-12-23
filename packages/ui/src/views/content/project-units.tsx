'use client';

import {
  type ContentReferenceListResponse,
  contentReferenceListResponseSchema,
  type Media,
  type Project,
  type ReferenceItem,
  type Unit,
  type UnitDetail,
  unitDetailSchema,
  type UnitHistoryEntry,
  type UnitStatus,
  unitStatusValues,
} from '@reih/contracts';
import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { useApi, useErrorText, useMe } from '../../api/hooks';
import { useFullList, useRefreshLists, withQuery } from '../../api/lists';
import { type Column, DataTable } from '../../components/data-table';
import { ConfirmDialog, Dialog } from '../../components/dialog';
import {
  ApiForm,
  CheckboxField,
  SelectField,
  TextField,
  useApiForm,
  useFieldErrorText,
} from '../../components/forms';
import { groupDecimal, groupWhole } from '../../utils/decimal';
import { localName } from '../../utils/names';
import { LoadState, SideListsError } from '../../components/shell';
import { Ltr, richTags } from '../../components/text';
import { DateTime } from '../../components/dates';
import { amenityCheckable } from '../../view-models/project-form-model';
import {
  includeIds,
  inlinePriceAction,
  unitChanges,
  unitDefaults,
  unitFormSchema,
} from '../../view-models/unit-form-model';
import { historyAuthor } from '../../view-models/unit-history-model';

const PROJECTS = '/content/projects';
const REFERENCE = '/content/reference';
/** P4.4 plan: the whole list of a project's units, at most 500, on one page. */
const UNITS_PAGE_SIZE = 500;

/** The reference lists a unit names, by the endpoint's kind. */
const KINDS = {
  propertyTypeId: 'property-types',
  layoutId: 'layouts',
  unitLevelId: 'unit-levels',
  furnishingTypeId: 'furnishing-types',
} as const;
type ReferenceField = keyof typeof KINDS;
type ReferenceLists = Record<ReferenceField | 'tagIds', ReferenceItem[]>;

/**
 * Every reference list a set of units needs, with the ids already on them included, so a
 * deactivated item still shows its name (FR-ADM-04); isActive false marks it.
 */
function useReferenceLists(units: readonly Unit[] | undefined, enabled = true) {
  const api = useApi();
  const include = {
    propertyTypeId: includeIds((units ?? []).map((unit) => unit.propertyTypeId)),
    layoutId: includeIds((units ?? []).map((unit) => unit.layoutId)),
    unitLevelId: includeIds((units ?? []).map((unit) => unit.unitLevelId)),
    furnishingTypeId: includeIds((units ?? []).map((unit) => unit.furnishingTypeId)),
    tagIds: includeIds((units ?? []).flatMap((unit) => unit.tagIds)),
  };
  return useQuery({
    enabled: enabled && units !== undefined,
    queryKey: ['list', REFERENCE, 'unit', include],
    queryFn: async (): Promise<ReferenceLists> => {
      const load = async (kind: string, ids: string | undefined) =>
        (
          await api.get<ContentReferenceListResponse>(
            withQuery(`${REFERENCE}/${kind}`, { include: ids }),
            { schema: contentReferenceListResponseSchema },
          )
        ).items;
      const [propertyTypeId, layoutId, unitLevelId, furnishingTypeId, tagIds] = await Promise.all([
        load(KINDS.propertyTypeId, include.propertyTypeId),
        load(KINDS.layoutId, include.layoutId),
        load(KINDS.unitLevelId, include.unitLevelId),
        load(KINDS.furnishingTypeId, include.furnishingTypeId),
        load('unit-tags', include.tagIds),
      ]);
      return { propertyTypeId, layoutId, unitLevelId, furnishingTypeId, tagIds };
    },
  });
}

/**
 * FR-DAT-08, FR-DAT-09, UC-05.9: a project's units in the API's order (by floor), with the price
 * and status changed in the row and each unit's permanent history. This tab sits outside the
 * archived project's disabled fieldset, so History still opens and closes there; it leaves out
 * every change itself on an archived project (the API refuses them with 409 PROJECT_ARCHIVED).
 */
export function UnitsTab({ project }: { project: Project }) {
  const t = useTranslations('content.projects.units');
  const tCommon = useTranslations('content.common');
  const locale = useLocale();
  const api = useApi();
  const refresh = useRefreshLists();
  const path = `${PROJECTS}/${project.id}/units`;
  const readOnly = project.status === 'archived';
  const units = useFullList<Unit>(path);
  const references = useReferenceLists(units.data);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Unit | null>(null);
  const [deleting, setDeleting] = useState<Unit | null>(null);
  const [history, setHistory] = useState<Unit | null>(null);

  const nameOf = (field: ReferenceField, id: string | null) => {
    if (!id) return null;
    const item = references.data?.[field].find((candidate) => candidate.id === id);
    if (!item) return null;
    return item.isActive
      ? localName(item, locale)
      : `${localName(item, locale)} ${t('deactivated')}`;
  };

  const columns: Column<Unit>[] = [
    { key: 'unit', header: t('columns.unit'), cell: (unit) => <Ltr>{unit.unitNumber}</Ltr> },
    {
      key: 'type',
      header: t('columns.type'),
      cell: (unit) => nameOf('propertyTypeId', unit.propertyTypeId) ?? '—',
    },
    {
      key: 'layout',
      header: t('columns.layout'),
      cell: (unit) => nameOf('layoutId', unit.layoutId) ?? '—',
    },
    {
      key: 'floor',
      header: t('columns.floor'),
      cell: (unit) => (unit.floorLabel ? <Ltr>{unit.floorLabel}</Ltr> : '—'),
    },
    {
      key: 'area',
      header: t('columns.area'),
      cell: (unit) => t.rich('sqm', { area: groupDecimal(unit.internalAreaSqm), ...richTags }),
    },
    {
      key: 'price',
      header: t('columns.price'),
      cell: (unit) => <PriceCell path={path} unit={unit} readOnly={readOnly} />,
    },
    {
      key: 'status',
      header: tCommon('status'),
      cell: (unit) => <StatusCell path={path} unit={unit} readOnly={readOnly} />,
    },
    {
      key: 'actions',
      header: tCommon('actions'),
      cell: (unit) => (
        <div className="reih-actions">
          <button type="button" onClick={() => setHistory(unit)}>
            {t('history.open')}
          </button>
          {!readOnly && (
            <>
              <button type="button" onClick={() => setEditing(unit)}>
                {tCommon('edit')}
              </button>
              <button type="button" onClick={() => setDeleting(unit)}>
                {tCommon('delete')}
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <section className="reih-card" aria-labelledby="project-units-title">
      {/* One header row (reference 19e, owner note 1): "N units" with New unit at its end. */}
      <div className="reih-panel-head">
        <h2 id="project-units-title">
          {units.data ? t.rich('count', { count: units.data.length, ...richTags }) : t('title')}
        </h2>
        {!readOnly && (
          <button type="button" className="reih-primary" onClick={() => setCreating(true)}>
            {t('new')}
          </button>
        )}
      </div>
      <p className="reih-hint">{readOnly ? t('readOnly') : t('hint')}</p>
      <SideListsError lists={[references]} />
      <DataTable
        caption={t('title')}
        hideCaption
        columns={columns}
        rows={units.data}
        rowKey={(unit) => unit.id}
        pending={units.isPending}
        error={units.error}
        onRetry={() => void units.refetch()}
        empty={readOnly ? t('emptyReadOnly') : t('empty')}
        pageSize={UNITS_PAGE_SIZE}
      />
      <Dialog
        open={creating || editing !== null}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
        title={
          editing ? t.rich('editTitle', { unit: editing.unitNumber, ...richTags }) : t('newTitle')
        }
        wide
      >
        {(creating || editing) && (
          <UnitDialogBody
            path={path}
            projectId={project.id}
            unit={editing ?? undefined}
            onDone={() => {
              setCreating(false);
              setEditing(null);
            }}
          />
        )}
      </Dialog>
      <Dialog
        open={history !== null}
        onClose={() => setHistory(null)}
        title={t.rich('history.title', { unit: history?.unitNumber ?? '', ...richTags })}
        wide
      >
        {history && <UnitHistory path={`${path}/${history.id}`} />}
      </Dialog>
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title={t('deleteTitle')}
        body={t.rich('deleteBody', { unit: deleting?.unitNumber ?? '', ...richTags })}
        confirmLabel={tCommon('delete')}
        danger
        onConfirm={async () => {
          if (!deleting) return;
          await api.delete(`${path}/${deleting.id}`);
          await refresh(path);
        }}
      />
    </section>
  );
}

// ---------------------------------------------------------------- price and status in the row

/** FR-DAT-08: Edit turns the price into a field; Enter saves, Esc cancels and sends nothing. */
function PriceCell({ path, unit, readOnly }: { path: string; unit: Unit; readOnly: boolean }) {
  const t = useTranslations('content.projects.units');
  const tDialog = useTranslations('dialog');
  const api = useApi();
  const refresh = useRefreshLists();
  const errorText = useErrorText();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<ReactNode>(null);
  const [pending, setPending] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const errorId = useId();

  useEffect(() => {
    if (!editing && returnFocus.current) {
      returnFocus.current = false;
      editButton.current?.focus();
    }
  }, [editing]);

  const shown = unit.priceSyp ? (
    t.rich('syp', { price: groupWhole(unit.priceSyp), ...richTags })
  ) : (
    <span className="reih-muted">{t('noPrice')}</span>
  );
  if (readOnly) return <>{shown}</>;

  const close = () => {
    returnFocus.current = true;
    setEditing(false);
    setProblem(null);
  };
  const save = async () => {
    const action = inlinePriceAction(text, unit.priceSyp);
    if (action.kind === 'invalid') {
      setProblem(t.rich('priceInvalid', richTags));
      return;
    }
    if (action.kind === 'cannotClear') {
      setProblem(t('priceCannotClear'));
      return;
    }
    if (action.kind === 'unchanged') {
      close();
      return;
    }
    setPending(true);
    setProblem(null);
    try {
      await api.patch(`${path}/${unit.id}`, {
        body: { priceSyp: action.priceSyp },
        schema: unitDetailSchema,
      });
      await refresh(path);
      close();
    } catch (error) {
      setProblem(errorText(error));
    } finally {
      setPending(false);
    }
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      void save();
    } else if (event.key === 'Escape') {
      // Esc here cancels the edit only, never a dialog around it.
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  };

  if (!editing) {
    return (
      <div className="reih-inline-edit">
        <span>{shown}</span>
        <button
          ref={editButton}
          type="button"
          aria-label={t('editPriceOf', { unit: unit.unitNumber })}
          onClick={() => {
            setText(unit.priceSyp ?? '');
            setEditing(true);
          }}
        >
          {t('editPrice')}
        </button>
      </div>
    );
  }
  return (
    <div className="reih-inline-edit">
      <input
        // The field takes the focus as soon as Edit turns into it.
        autoFocus
        type="text"
        inputMode="decimal"
        dir="ltr"
        aria-label={t('priceOf', { unit: unit.unitNumber })}
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? errorId : undefined}
        value={text}
        disabled={pending}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
      />
      <button type="button" disabled={pending} onClick={() => void save()}>
        {pending ? tDialog('working') : t('savePrice')}
      </button>
      <button type="button" disabled={pending} onClick={close}>
        {tDialog('cancel')}
      </button>
      {problem && (
        <p id={errorId} role="alert" className="reih-field-error">
          {problem}
        </p>
      )}
    </div>
  );
}

/** FR-DAT-08: the status as a select; a change is saved at once and lands in the history. */
function StatusCell({ path, unit, readOnly }: { path: string; unit: Unit; readOnly: boolean }) {
  const t = useTranslations('content.projects.units');
  const api = useApi();
  const refresh = useRefreshLists();
  const errorText = useErrorText();
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<ReactNode>(null);
  const errorId = useId();
  if (readOnly) return <>{t(`status.${unit.status}`)}</>;

  const change = async (status: UnitStatus) => {
    setPending(true);
    setProblem(null);
    try {
      await api.patch(`${path}/${unit.id}`, { body: { status }, schema: unitDetailSchema });
      await refresh(path);
    } catch (error) {
      setProblem(errorText(error));
    } finally {
      setPending(false);
    }
  };
  return (
    <>
      <select
        aria-label={t('statusOf', { unit: unit.unitNumber })}
        aria-describedby={problem ? errorId : undefined}
        value={unit.status}
        disabled={pending}
        aria-busy={pending}
        onChange={(event) => void change(event.target.value as UnitStatus)}
      >
        {unitStatusValues.map((status) => (
          <option key={status} value={status}>
            {t(`status.${status}`)}
          </option>
        ))}
      </select>
      {problem && (
        <p id={errorId} role="alert" className="reih-field-error">
          {problem}
        </p>
      )}
    </>
  );
}

// ---------------------------------------------------------------- history (FR-DAT-09, BR-16)

function UnitHistory({ path }: { path: string }) {
  const t = useTranslations('content.projects.units');
  const api = useApi();
  const me = useMe();
  const detail = useQuery({
    queryKey: ['item', path],
    queryFn: () => api.get<UnitDetail>(path, { schema: unitDetailSchema }),
  });
  const value = (entry: UnitHistoryEntry, raw: string | null) => {
    if (raw === null) return <span className="reih-muted">{t('history.none')}</span>;
    return entry.field === 'price'
      ? t.rich('syp', { price: groupWhole(raw), ...richTags })
      : t(`status.${raw as UnitStatus}`);
  };
  const who = (entry: UnitHistoryEntry) => {
    const author = historyAuthor(entry, me.data?.user.id);
    if (author.kind === 'you') return t('history.you');
    if (author.kind === 'operator') return t('history.operator');
    return <bdi>{author.name}</bdi>;
  };
  const columns: Column<UnitHistoryEntry>[] = [
    { key: 'when', header: t('history.when'), cell: (entry) => <DateTime iso={entry.changedAt} /> },
    {
      key: 'field',
      header: t('history.field'),
      cell: (entry) => t(`history.fields.${entry.field}`),
    },
    {
      key: 'change',
      header: t('history.change'),
      cell: (entry) => (
        <>
          {/* Each value in its own span: two prices are both keyed "ltr0" by t.rich. */}
          <span>{value(entry, entry.oldValue)}</span>{' '}
          <span className="reih-flow-arrow" aria-hidden="true">
            →
          </span>
          <span className="reih-visually-hidden">{t('history.to')}</span>{' '}
          <span>{value(entry, entry.newValue)}</span>
        </>
      ),
    },
    { key: 'who', header: t('history.who'), cell: who },
  ];
  return (
    <>
      <p className="reih-hint">{t('history.hint')}</p>
      <DataTable
        caption={t('history.caption')}
        columns={columns}
        rows={detail.data?.history}
        rowKey={(entry) => `${entry.changedAt}-${entry.field}`}
        pending={detail.isPending}
        error={detail.error}
        onRetry={() => void detail.refetch()}
        empty={t('history.empty')}
        pageSize={100}
      />
    </>
  );
}

// ---------------------------------------------------------------- create and edit

/** The form mounts only after its options have loaded, so a select never sends a value it lacks. */
function UnitDialogBody({
  path,
  projectId,
  unit,
  onDone,
}: {
  path: string;
  projectId: string;
  unit?: Unit;
  onDone: () => void;
}) {
  const references = useReferenceLists(unit ? [unit] : []);
  const floorPlans = useFullList<Media>(`${PROJECTS}/${projectId}/media`, { type: 'floor_plan' });
  return (
    <LoadState
      pending={references.isPending || floorPlans.isPending}
      error={references.error ?? floorPlans.error}
      onRetry={() => {
        void references.refetch();
        void floorPlans.refetch();
      }}
    >
      {references.data && floorPlans.data && (
        <UnitForm
          path={path}
          unit={unit}
          references={references.data}
          floorPlans={floorPlans.data}
          onDone={onDone}
        />
      )}
    </LoadState>
  );
}

function UnitForm({
  path,
  unit,
  references,
  floorPlans,
  onDone,
}: {
  path: string;
  unit?: Unit;
  references: ReferenceLists;
  floorPlans: Media[];
  onDone: () => void;
}) {
  const t = useTranslations('content.projects.units');
  const tCommon = useTranslations('content.common');
  const tDialog = useTranslations('dialog');
  const locale = useLocale();
  const api = useApi();
  const refresh = useRefreshLists();
  const fieldError = useFieldErrorText();
  const form = useApiForm(unitFormSchema, {
    defaultValues: unitDefaults(unit) as never,
    onSubmit: async (values) => {
      if (unit) {
        const changes = unitChanges(unit, values);
        if (Object.keys(changes).length > 0) {
          await api.patch(`${path}/${unit.id}`, { body: changes, schema: unitDetailSchema });
        }
      } else {
        await api.post(path, { body: values, schema: unitDetailSchema });
      }
      await refresh(path);
      onDone();
    },
  });
  const { register, formState, watch, setValue } = form.form;
  const { errors } = formState;
  const tagIds = (watch('tagIds') ?? []) as string[];

  const option = (item: ReferenceItem) => (
    <option key={item.id} value={item.id}>
      {localName(item, locale)}
      {item.isActive ? '' : ` ${t('deactivated')}`}
    </option>
  );
  const select = (field: ReferenceField, required: boolean) => (
    <SelectField
      label={t(`fields.${field}`)}
      required={required}
      aria-required={required ? 'true' : undefined}
      error={fieldError(errors[field]?.message)}
      {...register(field)}
    >
      <option value="">{required ? t('choose') : t('none')}</option>
      {references[field].map(option)}
    </SelectField>
  );

  return (
    <ApiForm
      api={form}
      submitLabel={unit ? tCommon('save') : t('create')}
      pendingLabel={tDialog('working')}
      secondary={
        <button type="button" onClick={onDone}>
          {tDialog('cancel')}
        </button>
      }
    >
      <div className="reih-form-grid">
        <TextField
          label={t('fields.unitNumber')}
          dir="ltr"
          maxLength={30}
          required
          aria-required="true"
          error={fieldError(errors.unitNumber?.message)}
          {...register('unitNumber')}
        />
        <SelectField
          label={t('fields.status')}
          error={fieldError(errors.status?.message)}
          {...register('status')}
        >
          {unitStatusValues.map((status) => (
            <option key={status} value={status}>
              {t(`status.${status}`)}
            </option>
          ))}
        </SelectField>
        {select('propertyTypeId', true)}
        {select('layoutId', true)}
        {select('unitLevelId', false)}
        {select('furnishingTypeId', false)}
        <TextField
          label={t('fields.internalAreaSqm')}
          inputMode="decimal"
          dir="ltr"
          required
          aria-required="true"
          hint={t.rich('decimalHint', richTags)}
          error={fieldError(errors.internalAreaSqm?.message)}
          {...register('internalAreaSqm')}
        />
        <TextField
          label={t('fields.totalAreaSqm')}
          inputMode="decimal"
          dir="ltr"
          hint={t.rich('decimalHint', richTags)}
          error={fieldError(errors.totalAreaSqm?.message)}
          {...register('totalAreaSqm')}
        />
        <TextField
          label={t('fields.priceSyp')}
          inputMode="decimal"
          dir="ltr"
          hint={t.rich('priceHint', richTags)}
          error={fieldError(errors.priceSyp?.message)}
          {...register('priceSyp')}
        />
        <TextField
          label={t('fields.bathrooms')}
          inputMode="numeric"
          dir="ltr"
          error={fieldError(errors.bathrooms?.message)}
          {...register('bathrooms')}
        />
        <TextField
          label={t('fields.floorLabel')}
          dir="ltr"
          maxLength={10}
          hint={t.rich('floorHint', richTags)}
          error={fieldError(errors.floorLabel?.message)}
          {...register('floorLabel')}
        />
        <TextField
          label={t('fields.view')}
          maxLength={100}
          error={fieldError(errors.view?.message)}
          {...register('view')}
        />
        <SelectField
          label={t('fields.floorPlanMediaId')}
          hint={floorPlans.length === 0 ? t('noFloorPlans') : undefined}
          error={fieldError(errors.floorPlanMediaId?.message)}
          {...register('floorPlanMediaId')}
        >
          <option value="">{t('none')}</option>
          {floorPlans.map((media) => (
            <option key={media.id} value={media.id}>
              {media.title}
            </option>
          ))}
        </SelectField>
      </div>
      <fieldset className="reih-field reih-checks">
        <legend>{t('fields.tagIds')}</legend>
        {references.tagIds.length === 0 && <p className="reih-hint">{t('noTags')}</p>}
        {references.tagIds.map((tag) => {
          const on = tagIds.includes(tag.id);
          return (
            <CheckboxField
              key={tag.id}
              checked={on}
              disabled={!amenityCheckable(tag, on)}
              onChange={(event) =>
                setValue(
                  'tagIds',
                  event.target.checked ? [...tagIds, tag.id] : tagIds.filter((id) => id !== tag.id),
                  { shouldDirty: true },
                )
              }
              label={`${localName(tag, locale)}${tag.isActive ? '' : ` ${t('deactivated')}`}`}
            />
          );
        })}
        {errors.tagIds && <p className="reih-field-error">{fieldError(errors.tagIds.message)}</p>}
      </fieldset>
    </ApiForm>
  );
}
