'use client';

import { type Project, projectSchema } from '@reih/contracts';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { useApi } from '../../api/hooks';
import { Dialog } from '../../components/dialog';
import {
  ApiForm,
  TextAreaField,
  TextField,
  useApiForm,
  useFieldErrorText,
} from '../../components/forms';
import { marketToday } from '../../utils/format';
import { localName } from '../../utils/names';
import { PROJECTS_PATH, useProjectUpdated } from '../../hooks/use-project-updated';
import { verifyFormDefaults, verifyFormSchema } from '../../view-models/verify-form-model';

type NamedProject = { id: string; nameAr: string; nameEn: string };

/**
 * FR-DAT-10, UC-05.10: records a verification (date, source, notes). The date is today in the UAE by
 * default and never later; the API checks it again. Used by the project header and by Needs
 * verification. The form mounts each time the dialog opens, so it starts from today again.
 */
export function VerifyDialog({
  project,
  open,
  onClose,
  onVerified,
}: {
  project: NamedProject | null;
  open: boolean;
  onClose: () => void;
  /** Called with the project the API answered, after its query and the lists are updated. */
  onVerified?: (project: Project) => void;
}) {
  const t = useTranslations('content.projects.verify');
  const locale = useLocale();
  return (
    <Dialog
      open={open && project !== null}
      onClose={onClose}
      title={project ? t('title', { name: localName(project, locale) }) : ''}
    >
      {project && (
        <VerifyForm
          project={project}
          onCancel={onClose}
          onVerified={(saved) => {
            onVerified?.(saved);
            onClose();
          }}
        />
      )}
    </Dialog>
  );
}

function VerifyForm({
  project,
  onCancel,
  onVerified,
}: {
  project: NamedProject;
  onCancel: () => void;
  onVerified: (project: Project) => void;
}) {
  const t = useTranslations('content.projects.verify');
  const tDialog = useTranslations('dialog');
  const fieldError = useFieldErrorText();
  const api = useApi();
  const updated = useProjectUpdated();
  const schema = useMemo(() => verifyFormSchema(), []);
  const form = useApiForm(schema, {
    defaultValues: verifyFormDefaults(),
    onSubmit: async (body) => {
      const saved = await api.post<Project>(`${PROJECTS_PATH}/${project.id}/verify`, {
        body,
        schema: projectSchema,
      });
      await updated(saved);
      onVerified(saved);
    },
  });
  const {
    register,
    formState: { errors },
  } = form.form;
  return (
    <ApiForm
      api={form}
      submitLabel={t('submit')}
      pendingLabel={tDialog('working')}
      secondary={
        <button type="button" onClick={onCancel}>
          {tDialog('cancel')}
        </button>
      }
    >
      <p>{t('intro')}</p>
      <TextField
        label={t('date')}
        type="date"
        dir="ltr"
        max={marketToday()}
        required
        aria-required="true"
        hint={t('dateHint')}
        error={fieldError(errors.date?.message)}
        {...register('date')}
      />
      <TextField
        label={t('source')}
        dir="auto"
        maxLength={500}
        required
        aria-required="true"
        hint={t('sourceHint')}
        error={fieldError(errors.source?.message)}
        {...register('source')}
      />
      <TextAreaField
        label={t('notes')}
        dir="auto"
        rows={3}
        maxLength={2000}
        hint={t('notesHint')}
        error={fieldError(errors.notes?.message)}
        {...register('notes')}
      />
    </ApiForm>
  );
}
