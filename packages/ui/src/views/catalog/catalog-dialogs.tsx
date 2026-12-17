'use client';

import {
  type CatalogSummary,
  createCatalogRequestSchema,
  duplicateCatalogRequestSchema,
  updateCatalogRequestSchema,
} from '@reih/contracts';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { FieldErrors, UseFormRegister } from 'react-hook-form';
import { ConfirmDialog, Dialog } from '../../components/dialog';
import { ApiForm, TextField, useApiForm, useFieldErrorText } from '../../components/forms';
import { useCatalogActions } from '../../hooks/use-catalogs';
import { fitTitle } from '../../view-models/catalog-library-model';
import { userTags } from './parts';

/** An empty client name is no client name (null), as the API stores it. */
const blankToNull = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? null : value;

type TitleValues = { title?: string; clientName?: string | null };

/** The title and the optional client name of a catalog (FR-CAT-01). */
function CatalogFields({
  register,
  errors,
  withClient = true,
}: {
  register: UseFormRegister<TitleValues>;
  errors: FieldErrors<TitleValues>;
  withClient?: boolean;
}) {
  const t = useTranslations('catalogs.fields');
  const fieldError = useFieldErrorText();
  return (
    <div className="reih-form-grid">
      <TextField
        label={t('title')}
        placeholder={t('titleHint')}
        maxLength={200}
        autoComplete="off"
        aria-required="true"
        error={fieldError(errors.title?.message)}
        {...register('title')}
      />
      {withClient && (
        <TextField
          label={t('clientName')}
          maxLength={150}
          autoComplete="off"
          error={fieldError(errors.clientName?.message)}
          {...register('clientName', { setValueAs: blankToNull })}
        />
      )}
    </div>
  );
}

function Cancel({ onClick }: { onClick: () => void }) {
  const t = useTranslations('dialog');
  return (
    <button type="button" onClick={onClick}>
      {t('cancel')}
    </button>
  );
}

/** FR-CAT-01: a new, empty catalog; the caller opens it. */
export function CreateCatalogDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (catalog: CatalogSummary) => void;
}) {
  const t = useTranslations('catalogs.create');
  return (
    <Dialog open={open} onClose={onClose} title={t('title')}>
      <CreateForm onClose={onClose} onCreated={onCreated} />
    </Dialog>
  );
}

function CreateForm({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (catalog: CatalogSummary) => void;
}) {
  const t = useTranslations('catalogs.create');
  const actions = useCatalogActions();
  const form = useApiForm(createCatalogRequestSchema, {
    defaultValues: { title: '', clientName: null },
    onSubmit: async (values) => onCreated(await actions.create(values)),
  });
  return (
    <ApiForm
      api={form}
      submitLabel={t('submit')}
      pendingLabel={t('working')}
      secondary={<Cancel onClick={onClose} />}
    >
      <CatalogFields
        register={form.form.register as UseFormRegister<TitleValues>}
        errors={form.form.formState.errors}
      />
    </ApiForm>
  );
}

/** FR-CAT-07: a new title and client name. */
export function RenameCatalogDialog({
  catalog,
  onClose,
  onRenamed,
}: {
  catalog: Pick<CatalogSummary, 'id' | 'title' | 'clientName'> | null;
  onClose: () => void;
  onRenamed: (catalog: CatalogSummary) => void;
}) {
  const t = useTranslations('catalogs.rename');
  return (
    <Dialog open={catalog !== null} onClose={onClose} title={t('title')}>
      {catalog && <RenameForm catalog={catalog} onClose={onClose} onRenamed={onRenamed} />}
    </Dialog>
  );
}

function RenameForm({
  catalog,
  onClose,
  onRenamed,
}: {
  catalog: Pick<CatalogSummary, 'id' | 'title' | 'clientName'>;
  onClose: () => void;
  onRenamed: (catalog: CatalogSummary) => void;
}) {
  const t = useTranslations('catalogs.rename');
  const actions = useCatalogActions();
  const form = useApiForm(updateCatalogRequestSchema, {
    defaultValues: { title: catalog.title, clientName: catalog.clientName },
    onSubmit: async (values) => {
      const saved = await actions.update(catalog.id, {
        title: values.title,
        clientName: values.clientName ?? null,
      });
      onRenamed(saved);
      onClose();
    },
  });
  return (
    <ApiForm
      api={form}
      submitLabel={t('submit')}
      pendingLabel={t('working')}
      secondary={<Cancel onClick={onClose} />}
    >
      <CatalogFields
        register={form.form.register as UseFormRegister<TitleValues>}
        errors={form.form.formState.errors}
      />
    </ApiForm>
  );
}

/** FR-CAT-07: a copy with the same items and settings and no versions (owner's answer 6). */
export function DuplicateCatalogDialog({
  catalog,
  onClose,
  onDuplicated,
}: {
  catalog: Pick<CatalogSummary, 'id' | 'title'> | null;
  onClose: () => void;
  onDuplicated: (catalog: CatalogSummary) => void;
}) {
  const t = useTranslations('catalogs.duplicate');
  return (
    <Dialog open={catalog !== null} onClose={onClose} title={t('title')}>
      {catalog && <DuplicateForm catalog={catalog} onClose={onClose} onDuplicated={onDuplicated} />}
    </Dialog>
  );
}

function DuplicateForm({
  catalog,
  onClose,
  onDuplicated,
}: {
  catalog: Pick<CatalogSummary, 'id' | 'title'>;
  onClose: () => void;
  onDuplicated: (catalog: CatalogSummary) => void;
}) {
  const t = useTranslations('catalogs.duplicate');
  const actions = useCatalogActions();
  const form = useApiForm(duplicateCatalogRequestSchema, {
    defaultValues: { title: fitTitle(t('defaultTitle', { title: catalog.title })) },
    onSubmit: async (values) => {
      onDuplicated(await actions.duplicate(catalog.id, values.title));
      onClose();
    },
  });
  return (
    <ApiForm
      api={form}
      submitLabel={t('submit')}
      pendingLabel={t('working')}
      secondary={<Cancel onClick={onClose} />}
    >
      <p className="reih-muted">{t('body')}</p>
      <CatalogFields
        register={form.form.register as UseFormRegister<TitleValues>}
        errors={form.form.formState.errors}
        withClient={false}
      />
    </ApiForm>
  );
}

/**
 * FR-CAT-07: the P7.1 API's delete is a soft delete (CatalogRepository.softDelete sets deleted_at):
 * the catalog leaves the library and can no longer be opened, while its versions and their PDFs
 * stay unchanged (BR-11) but can no longer be downloaded. The text says exactly that.
 */
export function DeleteCatalogDialog({
  catalog,
  onClose,
  onDeleted,
}: {
  catalog: Pick<CatalogSummary, 'id' | 'title'> | null;
  onClose: () => void;
  onDeleted: (title: string) => void;
}) {
  const tDelete = useTranslations('catalogs.delete');
  const actions = useCatalogActions();
  const body: ReactNode = catalog
    ? tDelete.rich('body', { title: catalog.title, ...userTags })
    : null;
  return (
    <ConfirmDialog
      open={catalog !== null}
      onClose={onClose}
      title={tDelete('title')}
      body={body}
      confirmLabel={tDelete('confirm')}
      danger
      onConfirm={async () => {
        if (!catalog) return;
        await actions.remove(catalog.id);
        onDeleted(catalog.title);
      }}
    />
  );
}
