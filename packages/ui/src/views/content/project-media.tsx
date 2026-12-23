'use client';

import {
  type Media,
  MEDIA_MAX_BYTES,
  mediaSchema,
  type MediaType,
  mediaTypeValues,
  type Project,
} from '@reih/contracts';
import { useTranslations } from 'next-intl';
import {
  type DragEvent,
  type FormEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { isUploadCancelled } from '../../api/errors';
import { useApi, useErrorText } from '../../api/hooks';
import { useFullList, useRefreshLists } from '../../api/lists';
import { type Column, DataTable } from '../../components/data-table';
import { ConfirmDialog, Dialog } from '../../components/dialog';
import {
  ApiForm,
  applyServerFieldErrors,
  ErrorSummary,
  FormMessage,
  SelectField,
  TextAreaField,
  TextField,
  useApiForm,
  useFieldErrorText,
  useZodForm,
} from '../../components/forms';
import { Ltr, ltrMarkup, richTags } from '../../components/text';
import {
  checkMediaFile,
  formatBytes,
  isLicensedImageBlock,
  mediaAccept,
  mediaEditDefaults,
  mediaEditFormSchema,
  mediaFormData,
  mediaUploadDefaults,
  mediaUploadFormSchema,
  reorderPatches,
} from '../../view-models/media-model';

const PROJECTS = '/content/projects';
/** The fields of the upload form, so the API's VALIDATION_FAILED lands on them. */
const UPLOAD_FIELDS = ['type', 'title', 'displayOrder', 'sourceNote', 'licenseNote'] as const;
/** Every media item of a project on one page: Move up and Move down work across the whole list. */
const MEDIA_PAGE_SIZE = 500;

type Outcome = { tone: 'success' | 'info'; text: ReactNode } | { tone: 'error'; error: unknown };

/**
 * FR-DAT-06, BR-14, UC-05.7: a project's images, floor plans, brochures, master plans and videos,
 * each with its source and license note. An archived project's media are shown read-only (the API
 * refuses every change with 409 PROJECT_ARCHIVED as well).
 */
export function MediaTab({ project }: { project: Project }) {
  const t = useTranslations('content.projects.media');
  const path = `${PROJECTS}/${project.id}/media`;
  const readOnly = project.status === 'archived';
  return (
    <div className="reih-stack">
      {readOnly ? <p className="reih-hint">{t('readOnly')}</p> : <MediaUploadForm path={path} />}
      <MediaList path={path} readOnly={readOnly} />
    </div>
  );
}

// ---------------------------------------------------------------- upload

function MediaUploadForm({ path }: { path: string }) {
  const t = useTranslations('content.projects.media');
  const api = useApi();
  const refresh = useRefreshLists();
  const errorText = useErrorText();
  const fieldError = useFieldErrorText();
  const form = useZodForm(mediaUploadFormSchema, mediaUploadDefaults());
  const { errors, submitCount } = form.formState;
  const input = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);
  const fileId = useId();
  const progressId = useId();
  const titleId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [fileProblem, setFileProblem] = useState<ReturnType<typeof checkMediaFile>>(null);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<{ loaded: number; total: number } | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const type = form.watch('type') as MediaType;
  const uploading = progress !== null;

  // Leaving the page cancels an upload still running.
  useEffect(() => () => controller.current?.abort(), []);

  const choose = (chosen: File | null) => {
    setFile(chosen);
    setFileProblem(null);
    setOutcome(null);
  };

  const drop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (uploading) return;
    const dropped = event.dataTransfer.files;
    if (dropped.length === 0) return;
    // The input shows the dropped file too, so both ways of choosing look the same.
    if (input.current) input.current.files = dropped;
    choose(dropped[0] ?? null);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setOutcome(null);
    const problem = checkMediaFile(form.getValues('type') as MediaType, file);
    setFileProblem(problem);
    void form.handleSubmit(async (values) => {
      if (problem || !file) {
        input.current?.focus();
        return;
      }
      const abort = new AbortController();
      controller.current = abort;
      setProgress({ loaded: 0, total: file.size });
      try {
        const saved = await api.upload(path, mediaFormData(values, file, file.name), {
          schema: mediaSchema,
          signal: abort.signal,
          onProgress: (loaded, total) => setProgress({ loaded, total }),
        });
        await refresh(path);
        // The next file is often of the same type, source and license: those stay.
        form.reset({ ...form.getValues(), title: '', displayOrder: '' });
        if (input.current) input.current.value = '';
        setFile(null);
        setOutcome({
          tone: 'success',
          text: t.rich('uploaded', { title: saved.title, ...richTags }),
        });
      } catch (error) {
        if (isUploadCancelled(error)) {
          setOutcome({ tone: 'info', text: errorText(error) });
        } else if (!applyServerFieldErrors(form, error, [...UPLOAD_FIELDS])) {
          setOutcome({ tone: 'error', error });
        }
      } finally {
        controller.current = null;
        setProgress(null);
      }
    })();
  };

  const percent =
    progress && progress.total > 0 ? Math.floor((progress.loaded / progress.total) * 100) : 0;

  return (
    <section className="reih-card" aria-labelledby={titleId}>
      <h2 id={titleId}>{t('uploadTitle')}</h2>
      <ErrorSummary errors={errors} submitCount={submitCount} />
      {outcome?.tone === 'error' ? (
        <FormMessage tone="error">{errorText(outcome.error)}</FormMessage>
      ) : (
        outcome && <FormMessage tone={outcome.tone}>{outcome.text}</FormMessage>
      )}
      <form method="post" className="reih-form" onSubmit={submit} noValidate>
        <fieldset className="reih-plain-fieldset reih-upload-fields" disabled={uploading}>
          <SelectField
            label={t('fields.type')}
            error={fieldError(errors.type?.message)}
            {...form.register('type', { onChange: () => setFileProblem(null) })}
          >
            {mediaTypeValues.map((value) => (
              <option key={value} value={value}>
                {t(`types.${value}`)}
              </option>
            ))}
          </SelectField>
          <TextField
            label={t('fields.title')}
            maxLength={200}
            required
            aria-required="true"
            error={fieldError(errors.title?.message)}
            {...form.register('title')}
          />
          <TextField
            label={t('fields.displayOrder')}
            inputMode="numeric"
            hint={t.rich('displayOrderHint', richTags)}
            error={fieldError(errors.displayOrder?.message)}
            {...form.register('displayOrder')}
          />
          <TextAreaField
            label={t('fields.sourceNote')}
            rows={2}
            maxLength={1000}
            required
            aria-required="true"
            hint={t('sourceNoteHint')}
            error={fieldError(errors.sourceNote?.message)}
            {...form.register('sourceNote')}
          />
          <TextAreaField
            label={t('fields.licenseNote')}
            rows={2}
            maxLength={1000}
            required
            aria-required="true"
            hint={t('licenseNoteHint')}
            error={fieldError(errors.licenseNote?.message)}
            {...form.register('licenseNote')}
          />
          <div
            className="reih-dropzone"
            data-active={dragging ? 'true' : undefined}
            data-invalid={fileProblem ? 'true' : undefined}
            onDragOver={(event) => {
              event.preventDefault();
              if (!uploading) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={drop}
          >
            <div className="reih-field" data-invalid={fileProblem ? 'true' : undefined}>
              <label htmlFor={fileId}>{t('fields.file')}</label>
              <input
                ref={input}
                id={fileId}
                type="file"
                accept={mediaAccept(type)}
                required
                aria-required="true"
                aria-invalid={fileProblem ? true : undefined}
                aria-describedby={`${fileId}-hint${fileProblem ? ` ${fileId}-error` : ''}`}
                onChange={(event) => choose(event.target.files?.[0] ?? null)}
              />
              <p id={`${fileId}-hint`} className="reih-hint">
                {t.rich('fileHint', {
                  // The Arabic list has its own <ltr> tags, and a value of t.rich must be text.
                  types: t.markup(`fileTypes.${type}`, ltrMarkup),
                  max: formatBytes(MEDIA_MAX_BYTES[type]),
                  ...richTags,
                })}
              </p>
              {fileProblem && (
                <p id={`${fileId}-error`} className="reih-field-error">
                  {t(`fileProblem.${fileProblem}`)}
                </p>
              )}
            </div>
            <p className="reih-hint">{t('dropHint')}</p>
            {file && (
              <p>
                {t.rich('chosen', { name: file.name, size: formatBytes(file.size), ...richTags })}
              </p>
            )}
          </div>
        </fieldset>
        {uploading ? (
          <div className="reih-upload-progress">
            <label htmlFor={progressId}>{t('uploading')}</label>
            <progress id={progressId} max={progress.total || 1} value={progress.loaded}>
              {percent}%
            </progress>
            <Ltr>{percent}%</Ltr>
            <button type="button" onClick={() => controller.current?.abort()}>
              {t('cancel')}
            </button>
          </div>
        ) : (
          <div className="reih-actions">
            <button type="submit" className="reih-primary">
              {t('upload')}
            </button>
          </div>
        )}
      </form>
    </section>
  );
}

// ---------------------------------------------------------------- list, reorder, edit, delete

function MediaList({ path, readOnly }: { path: string; readOnly: boolean }) {
  const t = useTranslations('content.projects.media');
  const tCommon = useTranslations('content.common');
  const api = useApi();
  const refresh = useRefreshLists();
  const errorText = useErrorText();
  const list = useFullList<Media>(path);
  const items = list.data;
  const [moving, setMoving] = useState(false);
  const [moveError, setMoveError] = useState<unknown>(null);
  const [focusAfter, setFocusAfter] = useState<{ id: string; direction: 'up' | 'down' } | null>(
    null,
  );
  const [editing, setEditing] = useState<Media | null>(null);
  const [deleting, setDeleting] = useState<Media | null>(null);
  const tableRef = useRef<HTMLDivElement>(null);

  // After a move, the focus follows the item to its new row (NFR-14).
  useEffect(() => {
    if (!focusAfter || moving) return;
    const root = tableRef.current;
    const find = (direction: string) =>
      root?.querySelector<HTMLButtonElement>(
        `[data-move="${focusAfter.id}"][data-direction="${direction}"]:not([disabled])`,
      );
    (find(focusAfter.direction) ?? find(focusAfter.direction === 'up' ? 'down' : 'up'))?.focus();
    setFocusAfter(null);
  }, [focusAfter, moving, items]);

  /** One PATCH per item whose order changes; on a failure, the error shows and the list reloads. */
  const move = async (index: number, offset: -1 | 1) => {
    if (!items) return;
    const item = items[index];
    if (!item) return;
    setMoving(true);
    setMoveError(null);
    try {
      for (const patch of reorderPatches(items, index, offset)) {
        await api.patch(`${path}/${patch.id}`, {
          body: { displayOrder: patch.displayOrder },
          schema: mediaSchema,
        });
      }
    } catch (error) {
      setMoveError(error);
    } finally {
      await refresh(path);
      setMoving(false);
      setFocusAfter({ id: item.id, direction: offset === -1 ? 'up' : 'down' });
    }
  };

  const columns: Column<Media>[] = [
    {
      key: 'order',
      header: t('columns.order'),
      cell: (row) => <Ltr>{row.displayOrder}</Ltr>,
    },
    {
      key: 'title',
      header: t('columns.title'),
      cell: (row) => (
        <a href={row.fileUrl} target="_blank" rel="noopener noreferrer">
          {row.title}
        </a>
      ),
    },
    { key: 'type', header: t('columns.type'), cell: (row) => t(`types.${row.type}`) },
    {
      key: 'size',
      header: t('columns.size'),
      cell: (row) => <Ltr>{formatBytes(row.sizeBytes)}</Ltr>,
    },
    { key: 'source', header: t('columns.source'), cell: (row) => row.sourceNote },
    { key: 'license', header: t('columns.license'), cell: (row) => row.licenseNote },
  ];
  if (!readOnly) {
    columns.push({
      key: 'actions',
      header: tCommon('actions'),
      cell: (row) => {
        const index = items?.indexOf(row) ?? -1;
        const last = (items?.length ?? 0) - 1;
        return (
          <div className="reih-actions">
            <button
              type="button"
              data-move={row.id}
              data-direction="up"
              disabled={moving || index <= 0}
              onClick={() => void move(index, -1)}
            >
              {t('moveUp')}
            </button>
            <button
              type="button"
              data-move={row.id}
              data-direction="down"
              disabled={moving || index >= last}
              onClick={() => void move(index, 1)}
            >
              {t('moveDown')}
            </button>
            <button type="button" disabled={moving} onClick={() => setEditing(row)}>
              {tCommon('edit')}
            </button>
            <button type="button" disabled={moving} onClick={() => setDeleting(row)}>
              {tCommon('delete')}
            </button>
          </div>
        );
      },
    });
  }

  return (
    <section className="reih-card" aria-labelledby="project-media-list-title">
      <h2 id="project-media-list-title">{t('listTitle')}</h2>
      {moveError !== null && (
        <FormMessage tone="error">
          {t('moveFailed')} {errorText(moveError)}
        </FormMessage>
      )}
      {moving && (
        <p role="status" className="reih-hint">
          {t('moving')}
        </p>
      )}
      <div ref={tableRef}>
        <DataTable
          caption={t('listTitle')}
          hideCaption
          columns={columns}
          rows={items}
          rowKey={(row) => row.id}
          pending={list.isPending}
          error={list.error}
          onRetry={() => void list.refetch()}
          empty={readOnly ? t('emptyReadOnly') : t('empty')}
          pageSize={MEDIA_PAGE_SIZE}
        />
      </div>
      <p className="reih-hint">{t('licenseHint')}</p>
      <Dialog open={editing !== null} onClose={() => setEditing(null)} title={t('editTitle')} wide>
        {editing && (
          <MediaEditForm
            path={path}
            media={editing}
            onDone={() => setEditing(null)}
            onCancel={() => setEditing(null)}
          />
        )}
      </Dialog>
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title={t('deleteTitle')}
        body={t.rich('deleteBody', { title: deleting?.title ?? '', ...richTags })}
        confirmLabel={tCommon('delete')}
        danger
        describeError={(error) => (isLicensedImageBlock(error) ? t('deleteBlocked') : null)}
        onConfirm={async () => {
          if (!deleting) return;
          await api.delete(`${path}/${deleting.id}`);
          await refresh(path);
        }}
      />
    </section>
  );
}

function MediaEditForm({
  path,
  media,
  onDone,
  onCancel,
}: {
  path: string;
  media: Media;
  onDone: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations('content.projects.media');
  const tCommon = useTranslations('content.common');
  const tDialog = useTranslations('dialog');
  const refresh = useRefreshLists();
  const api = useApi();
  const fieldError = useFieldErrorText();
  const form = useApiForm(mediaEditFormSchema, {
    defaultValues: mediaEditDefaults(media),
    onSubmit: async (values) => {
      await api.patch(`${path}/${media.id}`, { body: values, schema: mediaSchema });
      await refresh(path);
      onDone();
    },
  });
  const { errors } = form.form.formState;
  return (
    <ApiForm
      api={form}
      submitLabel={tCommon('save')}
      pendingLabel={tDialog('working')}
      secondary={
        <button type="button" onClick={onCancel}>
          {tDialog('cancel')}
        </button>
      }
    >
      <p className="reih-hint">
        {t.rich('editType', { type: t(`types.${media.type}`), ...richTags })}
      </p>
      <TextField
        label={t('fields.title')}
        maxLength={200}
        required
        aria-required="true"
        error={fieldError(errors.title?.message)}
        {...form.form.register('title')}
      />
      <TextField
        label={t('fields.displayOrder')}
        inputMode="numeric"
        required
        aria-required="true"
        hint={t.rich('displayOrderHint', richTags)}
        error={fieldError(errors.displayOrder?.message)}
        {...form.form.register('displayOrder')}
      />
      <TextAreaField
        label={t('fields.sourceNote')}
        rows={2}
        maxLength={1000}
        required
        aria-required="true"
        error={fieldError(errors.sourceNote?.message)}
        {...form.form.register('sourceNote')}
      />
      <TextAreaField
        label={t('fields.licenseNote')}
        rows={2}
        maxLength={1000}
        required
        aria-required="true"
        error={fieldError(errors.licenseNote?.message)}
        {...form.form.register('licenseNote')}
      />
    </ApiForm>
  );
}
