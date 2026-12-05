'use client';

import {
  CONSTRUCTION_PCT_MAX,
  type Milestone,
  milestoneTimingValues,
  MONTHS_AFTER_HANDOVER_MAX,
  type PaymentPlan,
  paymentPlanSchema,
  type Project,
} from '@reih/contracts';
import { useLocale, useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useId, useState } from 'react';
import { useFieldArray, useWatch } from 'react-hook-form';
import { ApiError } from '../../api/errors';
import { useApi, useErrorText } from '../../api/hooks';
import { useFullList, useRefreshLists } from '../../api/lists';
import { type Column, DataTable } from '../../data-table';
import { ConfirmDialog, Dialog } from '../../dialog';
import {
  ErrorSummary,
  FieldPair,
  FormMessage,
  SelectField,
  SubmitButton,
  TextField,
  useFieldErrorText,
  useZodForm,
} from '../../forms';
import { serverIssueKey } from '../../form-issues';
import { Ltr, richTags } from '../../text';
import { DateTime } from '../parts';
import {
  emptyMilestone,
  milestoneLabel,
  planDraft,
  planFormSchema,
  planIssueField,
  planTotal,
  TIMING_FIELD,
} from './plan-editor';

const PROJECTS = '/content/projects';

/**
 * FR-DAT-07, BR-02, UC-05.8: a project's payment plans, the default first. An archived project's
 * plans are shown read-only (the API refuses every change with 409 PROJECT_ARCHIVED as well).
 */
export function PlansTab({ project }: { project: Project }) {
  const t = useTranslations('content.projects.plans');
  const tCommon = useTranslations('content.common');
  const locale = useLocale();
  const api = useApi();
  const refresh = useRefreshLists();
  const errorText = useErrorText();
  const path = `${PROJECTS}/${project.id}/payment-plans`;
  const readOnly = project.status === 'archived';
  const list = useFullList<PaymentPlan>(path);
  const [editing, setEditing] = useState<PaymentPlan | 'new' | null>(null);
  const [deleting, setDeleting] = useState<PaymentPlan | null>(null);
  const [message, setMessage] = useState<
    { tone: 'success'; text: ReactNode } | { tone: 'error'; error: unknown } | null
  >(null);
  const [pendingDefault, setPendingDefault] = useState<string | null>(null);

  const makeDefault = async (plan: PaymentPlan) => {
    setPendingDefault(plan.id);
    setMessage(null);
    try {
      await api.post(`${path}/${plan.id}/default`, { schema: paymentPlanSchema });
      await refresh(path);
      setMessage({
        tone: 'success',
        text: t.rich('defaultSet', { name: plan.name, ...richTags }),
      });
    } catch (error) {
      setMessage({ tone: 'error', error });
    } finally {
      setPendingDefault(null);
    }
  };

  const columns: Column<PaymentPlan>[] = [
    {
      key: 'name',
      header: t('columns.name'),
      cell: (plan) => (
        <>
          {plan.name}
          {plan.isDefault && (
            <>
              {' '}
              <span className="reih-badge" data-tone="success">
                {t('default')}
              </span>
            </>
          )}
        </>
      ),
    },
    {
      key: 'milestones',
      header: t('columns.milestones'),
      cell: (plan) => (
        <ol className="reih-milestones">
          {plan.milestones.map((milestone) => (
            <li key={milestone.seq}>
              <Ltr>{milestone.percentage}%</Ltr> {milestoneLabel(milestone, locale)}
              {' · '}
              <MilestoneTiming milestone={milestone} />
            </li>
          ))}
        </ol>
      ),
    },
    {
      key: 'updated',
      header: tCommon('updated'),
      cell: (plan) => <DateTime iso={plan.updatedAt} />,
    },
  ];
  if (!readOnly) {
    columns.push({
      key: 'actions',
      header: tCommon('actions'),
      cell: (plan) => (
        <div className="reih-actions">
          <button type="button" onClick={() => setEditing(plan)}>
            {tCommon('edit')}
          </button>
          {!plan.isDefault && (
            <button
              type="button"
              disabled={pendingDefault !== null}
              aria-busy={pendingDefault === plan.id}
              onClick={() => void makeDefault(plan)}
            >
              {t('makeDefault')}
            </button>
          )}
          <button type="button" onClick={() => setDeleting(plan)}>
            {tCommon('delete')}
          </button>
        </div>
      ),
    });
  }

  return (
    <section className="reih-card" aria-labelledby="project-plans-title">
      <h2 id="project-plans-title">{t('title')}</h2>
      {readOnly ? (
        <p className="reih-hint">{t('readOnly')}</p>
      ) : (
        <>
          <p className="reih-hint">{t.rich('hint', richTags)}</p>
          <div className="reih-actions">
            <button type="button" className="reih-primary" onClick={() => setEditing('new')}>
              {t('new')}
            </button>
          </div>
        </>
      )}
      {message?.tone === 'success' && <FormMessage tone="success">{message.text}</FormMessage>}
      {message?.tone === 'error' && (
        <FormMessage tone="error">{errorText(message.error)}</FormMessage>
      )}
      <DataTable
        caption={t('title')}
        columns={columns}
        rows={list.data}
        rowKey={(plan) => plan.id}
        pending={list.isPending}
        error={list.error}
        onRetry={() => void list.refetch()}
        empty={readOnly ? t('emptyReadOnly') : t('empty')}
        pageSize={100}
      />
      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? t('newTitle') : t('editTitle')}
        wide
      >
        {editing !== null && (
          <PlanEditor
            path={path}
            plan={editing === 'new' ? undefined : editing}
            onSaved={(saved, created) => {
              setEditing(null);
              setMessage({
                tone: 'success',
                text: t.rich(created ? 'created' : 'saved', { name: saved.name, ...richTags }),
              });
            }}
            onCancel={() => setEditing(null)}
          />
        )}
      </Dialog>
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title={t('deleteTitle')}
        body={t.rich('deleteBody', { name: deleting?.name ?? '', ...richTags })}
        confirmLabel={tCommon('delete')}
        danger
        onConfirm={async () => {
          if (!deleting) return;
          setMessage(null);
          await api.delete(`${path}/${deleting.id}`);
          await refresh(path);
        }}
      />
    </section>
  );
}

/** A milestone's timing, with its date, construction share or months after handover. */
function MilestoneTiming({ milestone }: { milestone: Milestone }) {
  const t = useTranslations('content.projects.plans.timing');
  switch (milestone.timing) {
    case 'on_date':
      return t.rich('onDateValue', { date: milestone.dueDate ?? '', ...richTags });
    case 'construction_stage':
      return t.rich('constructionStageValue', { pct: milestone.constructionPct ?? 0, ...richTags });
    case 'after_handover':
      return t.rich('afterHandoverValue', {
        months: milestone.monthsAfterHandover ?? 0,
        ...richTags,
      });
    default:
      return t(milestone.timing);
  }
}

// ---------------------------------------------------------------- editor

function PlanEditor({
  path,
  plan,
  onSaved,
  onCancel,
}: {
  path: string;
  plan?: PaymentPlan;
  onSaved: (plan: PaymentPlan, created: boolean) => void;
  onCancel: () => void;
}) {
  const t = useTranslations('content.projects.plans');
  const tDialog = useTranslations('dialog');
  const api = useApi();
  const refresh = useRefreshLists();
  const errorText = useErrorText();
  const fieldError = useFieldErrorText();
  // The rows hold text (timing '' until chosen); planFormSchema turns them into the request body.
  const form = useZodForm(planFormSchema, planDraft(plan) as never);
  const { control, register, formState } = form;
  const { errors, isSubmitting, submitCount } = formState;
  const rows = useFieldArray({ control, name: 'milestones' });
  const watched = useWatch({ control, name: 'milestones' }) ?? [];
  const total = planTotal(watched.map((row) => ({ percentage: String(row?.percentage ?? '') })));
  const totalId = useId();
  const [failure, setFailure] = useState<unknown>(null);

  // react-hook-form re-checks only the field that changed, so the plan-level "must add up to
  // 100%" would stay after the total is fixed; it goes as soon as the live total is 100.00.
  const { clearErrors } = form;
  useEffect(() => {
    if (total.complete) clearErrors('milestones.root' as never);
  }, [total.complete, clearErrors]);

  const submit = form.handleSubmit(async (values) => {
    setFailure(null);
    try {
      const saved = plan
        ? await api.put(`${path}/${plan.id}`, { body: values, schema: paymentPlanSchema })
        : await api.post(path, { body: values, schema: paymentPlanSchema });
      await refresh(path);
      onSaved(saved, !plan);
    } catch (error) {
      // The API (and BR-02's trigger behind it) decides; its issues land on the same fields.
      let placed = false;
      if (error instanceof ApiError) {
        for (const issue of error.fieldIssues) {
          const field = planIssueField(issue.path);
          if (field) {
            form.setError(field as never, { message: serverIssueKey(issue.code) });
            placed = true;
          }
        }
      }
      if (!placed) setFailure(error);
    }
  });

  const listError =
    (errors.milestones as { root?: { message?: string }; message?: string })?.root?.message ??
    (errors.milestones as { message?: string } | undefined)?.message;

  return (
    <>
      <ErrorSummary errors={errors} submitCount={submitCount} />
      {failure !== null && <FormMessage tone="error">{errorText(failure)}</FormMessage>}
      <form className="reih-form" noValidate onSubmit={(event) => void submit(event)}>
        <TextField
          label={t('fields.name')}
          maxLength={120}
          required
          aria-required="true"
          hint={t.rich('nameHint', richTags)}
          error={fieldError(errors.name?.message)}
          {...register('name')}
        />
        <h3>{t('milestonesTitle')}</h3>
        {rows.fields.map((field, index) => {
          const timing = watched[index]?.timing as keyof typeof TIMING_FIELD | '' | undefined;
          const own = timing ? TIMING_FIELD[timing] : null;
          const rowErrors = errors.milestones?.[index];
          return (
            <fieldset key={field.id} className="reih-field reih-milestone">
              <legend>{t.rich('milestone', { n: index + 1, ...richTags })}</legend>
              <FieldPair>
                <TextField
                  label={t('fields.labelAr')}
                  dir="rtl"
                  maxLength={150}
                  required
                  aria-required="true"
                  error={fieldError(rowErrors?.labelAr?.message)}
                  {...register(`milestones.${index}.labelAr`)}
                />
                <TextField
                  label={t('fields.labelEn')}
                  dir="ltr"
                  maxLength={150}
                  required
                  aria-required="true"
                  error={fieldError(rowErrors?.labelEn?.message)}
                  {...register(`milestones.${index}.labelEn`)}
                />
              </FieldPair>
              <div className="reih-milestone-row">
                <TextField
                  label={t('fields.percentage')}
                  inputMode="decimal"
                  dir="ltr"
                  required
                  aria-required="true"
                  hint={t.rich('percentageHint', richTags)}
                  error={fieldError(rowErrors?.percentage?.message)}
                  {...register(`milestones.${index}.percentage`)}
                />
                <SelectField
                  label={t('fields.timing')}
                  required
                  aria-required="true"
                  error={fieldError(rowErrors?.timing?.message)}
                  {...register(`milestones.${index}.timing`)}
                >
                  <option value="">{t('chooseTiming')}</option>
                  {milestoneTimingValues.map((value) => (
                    <option key={value} value={value}>
                      {t(`timing.${value}`)}
                    </option>
                  ))}
                </SelectField>
                {own === 'dueDate' && (
                  <TextField
                    label={t('fields.dueDate')}
                    type="date"
                    required
                    aria-required="true"
                    error={fieldError(rowErrors?.dueDate?.message)}
                    {...register(`milestones.${index}.dueDate`)}
                  />
                )}
                {own === 'constructionPct' && (
                  <TextField
                    label={t('fields.constructionPct')}
                    inputMode="numeric"
                    dir="ltr"
                    required
                    aria-required="true"
                    hint={t.rich('rangeHint', { max: CONSTRUCTION_PCT_MAX, ...richTags })}
                    error={fieldError(rowErrors?.constructionPct?.message)}
                    {...register(`milestones.${index}.constructionPct`)}
                  />
                )}
                {own === 'monthsAfterHandover' && (
                  <TextField
                    label={t('fields.monthsAfterHandover')}
                    inputMode="numeric"
                    dir="ltr"
                    required
                    aria-required="true"
                    hint={t.rich('rangeHint', { max: MONTHS_AFTER_HANDOVER_MAX, ...richTags })}
                    error={fieldError(rowErrors?.monthsAfterHandover?.message)}
                    {...register(`milestones.${index}.monthsAfterHandover`)}
                  />
                )}
              </div>
              <div className="reih-actions">
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => rows.move(index, index - 1)}
                >
                  {t('moveUp')}
                </button>
                <button
                  type="button"
                  disabled={index === rows.fields.length - 1}
                  onClick={() => rows.move(index, index + 1)}
                >
                  {t('moveDown')}
                </button>
                <button
                  type="button"
                  disabled={rows.fields.length === 1}
                  onClick={() => rows.remove(index)}
                >
                  {t('removeMilestone')}
                </button>
              </div>
            </fieldset>
          );
        })}
        <div className="reih-actions">
          <button type="button" onClick={() => rows.append(emptyMilestone() as never)}>
            {t('addMilestone')}
          </button>
        </div>
        <p
          id={totalId}
          className="reih-alert reih-plan-total"
          data-tone={total.complete ? 'success' : 'error'}
          aria-live="polite"
          aria-atomic="true"
        >
          {t.rich(total.complete ? 'totalComplete' : 'totalIncomplete', {
            total: total.text,
            ...richTags,
          })}
          {total.invalid && <> {t('totalInvalid')}</>}
        </p>
        {listError && <p className="reih-field-error">{fieldError(listError)}</p>}
        <div className="reih-actions">
          <SubmitButton
            pending={isSubmitting}
            label={t('save')}
            pendingLabel={tDialog('working')}
          />
          <button type="button" onClick={onCancel}>
            {tDialog('cancel')}
          </button>
        </div>
      </form>
    </>
  );
}
