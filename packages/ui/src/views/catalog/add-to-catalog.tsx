'use client';

import { type CatalogSummary, createCatalogRequestSchema } from '@reih/contracts';
import { useTranslations } from 'next-intl';
import { type FormEvent, type ReactNode, useId, useState } from 'react';
import { ApiError } from '../../api/errors';
import { useErrorText } from '../../api/hooks';
import { Dialog } from '../../components/dialog';
import {
  ApiForm,
  FormMessage,
  TextField,
  useApiForm,
  useFieldErrorText,
} from '../../components/forms';
import { LoadState } from '../../components/shell';
import { richTags } from '../../components/text';
import { useCatalogActions, useCatalogChoices } from '../../hooks/use-catalogs';
import { userTags } from './parts';
import { Link } from '../../navigation';
import { readTab, writeTab } from '../../utils/tab-storage';
import {
  type CatalogChoice,
  choiceFrom,
  choiceValue,
  initialChoice,
  itemCount,
  LAST_CATALOG_KEY,
} from '../../view-models/add-to-catalog-model';

/** What is added: a project (project card) or one of its units (unit card, full units list). */
export type CatalogTargetLabel =
  { kind: 'project'; name: string } | { kind: 'unit'; number: string };

export interface AddedNotice {
  catalogId: string;
  title: string;
  count: number;
}

/**
 * FR-CAT-01, FR-PRJ-08, FR-UNT-04 (reference 08): "Add to catalog" with its dialog. The broker picks
 * one of their catalogs or starts a new one; a unit brings its project along (the API adds it). The
 * message after an add is a polite status with the catalog's counter and a link to it: it never
 * takes the focus, which goes back to this button when the dialog closes.
 */
export function AddToCatalogButton({
  projectId,
  unitId,
  label,
  detail,
}: {
  projectId: string;
  unitId?: string;
  label: CatalogTargetLabel;
  /** A line under the dialog's title: the developer and district, or the unit's project and price. */
  detail?: ReactNode;
}) {
  const t = useTranslations('project');
  const tAdd = useTranslations('catalogs.add');
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<AddedNotice | null>(null);
  const title =
    label.kind === 'project'
      ? tAdd.rich('titleProject', { name: label.name, ...userTags })
      : tAdd.rich('titleUnit', { number: label.number, ...userTags });
  return (
    <>
      <button
        type="button"
        className="reih-primary"
        onClick={() => {
          setNotice(null);
          setOpen(true);
        }}
      >
        {t('addToCatalog')}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={title}>
        {detail && <p className="reih-muted reih-add-detail">{detail}</p>}
        <AddForm
          projectId={projectId}
          unitId={unitId}
          onCancel={() => setOpen(false)}
          onAdded={(added) => {
            setNotice(added);
            setOpen(false);
          }}
        />
      </Dialog>
      <AddedToast notice={notice} onDismiss={() => setNotice(null)} />
    </>
  );
}

/** The polite message after an add (role="status"): always in the page, filled when needed. */
export function AddedToast({
  notice,
  onDismiss,
}: {
  notice: AddedNotice | null;
  onDismiss: () => void;
}) {
  const t = useTranslations('catalogs.add');
  return (
    <div role="status" className="reih-toast" data-open={notice ? 'true' : undefined}>
      {notice && (
        <>
          <span>{t.rich('added', { title: notice.title, count: notice.count, ...userTags })}</span>{' '}
          <Link href={`/catalogs/${notice.catalogId}`}>{t('open')}</Link>
          <button
            type="button"
            className="reih-toast-close"
            aria-label={t('dismiss')}
            onClick={onDismiss}
          >
            <span aria-hidden="true">✕</span>
          </button>
        </>
      )}
    </div>
  );
}

function AddForm({
  projectId,
  unitId,
  onCancel,
  onAdded,
}: {
  projectId: string;
  unitId?: string;
  onCancel: () => void;
  onAdded: (added: AddedNotice) => void;
}) {
  const choices = useCatalogChoices(true);
  return (
    <LoadState
      pending={choices.isPending}
      error={choices.error}
      onRetry={() => void choices.refetch()}
    >
      {choices.data && (
        <AddFormBody
          catalogs={choices.data.items}
          projectId={projectId}
          unitId={unitId}
          onCancel={onCancel}
          onAdded={onAdded}
        />
      )}
    </LoadState>
  );
}

/** The dialog's form once the broker's catalogs are loaded (exported for its component test). */
export function AddFormBody({
  catalogs,
  projectId,
  unitId,
  onCancel,
  onAdded,
}: {
  catalogs: CatalogSummary[];
  projectId: string;
  unitId?: string;
  onCancel: () => void;
  onAdded: (added: AddedNotice) => void;
}) {
  const t = useTranslations('catalogs');
  const tDialog = useTranslations('dialog');
  const actions = useCatalogActions();
  const errorText = useErrorText();
  const fieldError = useFieldErrorText();
  const name = useId();
  const [choice, setChoice] = useState<CatalogChoice>(() =>
    initialChoice(catalogs, readTab(LAST_CATALOG_KEY)),
  );
  const [pending, setPending] = useState(false);
  const [refusal, setRefusal] = useState<{ error: unknown; catalog: CatalogSummary } | null>(null);
  const body = unitId ? { projectId, unitId } : { projectId };

  const addTo = async (catalogId: string, title: string) => {
    const added = await actions.addItem(catalogId, body);
    writeTab(LAST_CATALOG_KEY, catalogId);
    onAdded({ catalogId, title, count: itemCount(added) });
  };

  const create = useApiForm(createCatalogRequestSchema, {
    defaultValues: { title: '', clientName: null },
    onSubmit: async (values) => {
      const catalog = await actions.create(values);
      await addTo(catalog.id, catalog.title);
    },
  });

  const addToExisting = async (event: FormEvent) => {
    event.preventDefault();
    if (choice.kind !== 'existing' || pending) return;
    const catalog = catalogs.find((item) => item.id === choice.id);
    if (!catalog) return;
    setPending(true);
    setRefusal(null);
    try {
      await addTo(catalog.id, catalog.title);
    } catch (error) {
      setRefusal({ error, catalog });
      setPending(false);
    }
  };

  const cancel = (
    <button type="button" onClick={onCancel}>
      {tDialog('cancel')}
    </button>
  );
  const { errors } = create.form.formState;

  return (
    <div className="reih-stack reih-add-to-catalog">
      <fieldset className="reih-catalog-choices">
        <legend>{t('add.yours')}</legend>
        {catalogs.map((catalog) => (
          <label key={catalog.id} className="reih-catalog-choice">
            <input
              type="radio"
              name={name}
              value={catalog.id}
              checked={choiceValue(choice) === catalog.id}
              onChange={(event) => {
                setRefusal(null);
                setChoice(choiceFrom(event.target.value));
              }}
            />
            <span>
              <b>
                <bdi>{catalog.title}</bdi>
              </b>
              <span className="reih-muted reih-small">
                {catalog.clientName ? <bdi>{catalog.clientName}</bdi> : t('add.noClient')}
                {' · '}
                {t.rich('counts', {
                  projects: catalog.projectCount,
                  units: catalog.unitCount,
                  ...richTags,
                })}
              </span>
            </span>
          </label>
        ))}
        <label className="reih-catalog-choice">
          <input
            type="radio"
            name={name}
            value="new"
            checked={choice.kind === 'new'}
            onChange={() => {
              setRefusal(null);
              setChoice({ kind: 'new' });
            }}
          />
          <span>
            <b>{t('add.newCatalog')}</b>
          </span>
        </label>
      </fieldset>
      {choice.kind === 'new' ? (
        <ApiForm
          api={create}
          submitLabel={t('add.submit')}
          pendingLabel={t('add.adding')}
          secondary={cancel}
        >
          <div className="reih-form-grid">
            <TextField
              label={t('fields.title')}
              placeholder={t('fields.titleHint')}
              maxLength={200}
              autoComplete="off"
              aria-required="true"
              error={fieldError(errors.title?.message)}
              {...create.form.register('title')}
            />
            <TextField
              label={t('fields.clientName')}
              maxLength={150}
              autoComplete="off"
              error={fieldError(errors.clientName?.message)}
              {...create.form.register('clientName', {
                setValueAs: (value: unknown) =>
                  typeof value === 'string' && value.trim() === '' ? null : value,
              })}
            />
          </div>
        </ApiForm>
      ) : (
        <form
          method="post"
          onSubmit={(event) => void addToExisting(event)}
          noValidate
          className="reih-form"
        >
          {refusal && (
            <FormMessage tone="error">
              {refusal.error instanceof ApiError && refusal.error.code === 'ALREADY_IN_CATALOG' ? (
                <>
                  {t.rich('add.already', { title: refusal.catalog.title, ...userTags })}{' '}
                  <Link href={`/catalogs/${refusal.catalog.id}`}>{t('add.open')}</Link>
                </>
              ) : (
                errorText(refusal.error)
              )}
            </FormMessage>
          )}
          <div className="reih-actions">
            <button type="submit" className="reih-primary" disabled={pending} aria-busy={pending}>
              {pending ? t('add.adding') : t('add.submit')}
            </button>
            {cancel}
          </div>
        </form>
      )}
    </div>
  );
}
