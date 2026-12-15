import {
  CONSTRUCTION_PCT_MAX,
  MILESTONE_LABEL_MAX,
  type MilestoneInput,
  type MilestoneTiming,
  milestoneTimingValues,
  MONTHS_AFTER_HANDOVER_MAX,
  PAYMENT_PLAN_NAME_MAX,
  type PaymentPlan,
  PLAN_MILESTONES_MAX,
} from '@reih/contracts';
import { z } from 'zod';
import {
  fromHundredths,
  PLAN_TOTAL_HUNDREDTHS,
  sumHundredths,
  toHundredths,
} from '../../utils/decimal';

/*
 * The payment plan editor (FR-DAT-07, BR-02): a plan's name and its milestone rows as the form holds
 * them (strings), the live total, and the request the API takes. The API checks every rule again
 * with decimal.js; these checks give the quick message only.
 */

export type TimingField = 'dueDate' | 'constructionPct' | 'monthsAfterHandover';

/** FR-DAT-07: the one field each timing takes; on_booking and on_handover take none (as the API). */
export const TIMING_FIELD: Readonly<Record<MilestoneTiming, TimingField | null>> = {
  on_booking: null,
  on_date: 'dueDate',
  construction_stage: 'constructionPct',
  on_handover: null,
  after_handover: 'monthsAfterHandover',
};

/** One milestone row of the form. Every field is text; timing is '' until one is chosen. */
export interface MilestoneRow {
  labelEn: string;
  labelAr: string;
  percentage: string;
  timing: MilestoneTiming | '';
  dueDate: string;
  constructionPct: string;
  monthsAfterHandover: string;
}

export interface PlanDraft {
  name: string;
  milestones: MilestoneRow[];
}

export function emptyMilestone(): MilestoneRow {
  return {
    labelEn: '',
    labelAr: '',
    percentage: '',
    timing: '',
    dueDate: '',
    constructionPct: '',
    monthsAfterHandover: '',
  };
}

/** The form's starting values: a stored plan's, in milestone order, or one empty row. */
export function planDraft(plan?: PaymentPlan): PlanDraft {
  if (!plan) return { name: '', milestones: [emptyMilestone()] };
  return {
    name: plan.name,
    milestones: [...plan.milestones]
      .sort((a, b) => a.seq - b.seq)
      .map((m) => ({
        labelEn: m.labelEn,
        labelAr: m.labelAr ?? '',
        percentage: m.percentage,
        timing: m.timing,
        dueDate: m.dueDate ?? '',
        constructionPct: m.constructionPct === null ? '' : String(m.constructionPct),
        monthsAfterHandover: m.monthsAfterHandover === null ? '' : String(m.monthsAfterHandover),
      })),
  };
}

/** A copy of rows with one moved up (-1) or down (+1); at either end the order stays. */
export function moveRow<T>(rows: readonly T[], index: number, offset: -1 | 1): T[] {
  const target = index + offset;
  const copy = [...rows];
  if (index < 0 || index >= rows.length || target < 0 || target >= rows.length) return copy;
  [copy[index], copy[target]] = [copy[target] as T, copy[index] as T];
  return copy;
}

/**
 * BR-02: the live total, in whole hundredths so it adds exactly. invalid is true while any
 * percentage is not a number with at most two decimals (it then counts as zero); complete only
 * when every percentage is valid and the total is exactly 100.00.
 */
export function planTotal(rows: readonly Pick<MilestoneRow, 'percentage'>[]) {
  const { total, invalid } = sumHundredths(rows.map((row) => row.percentage));
  return {
    hundredths: total,
    text: fromHundredths(total),
    invalid,
    complete: !invalid && total === PLAN_TOTAL_HUNDREDTHS,
  };
}

/** numeric(5,2) as the contract's percentageSchema: up to 3 digits, then up to 2 decimals. */
const PERCENTAGE = /^\d{1,3}(\.\d{1,2})?$/;
const WHOLE = /^\d+$/;

const label = z.string().trim().min(1).max(MILESTONE_LABEL_MAX);

/** The timing comes from a select, so anything but one of its options is "not chosen": required. */
const timing = z.enum(milestoneTimingValues, { error: 'validation.required' });

/** Why a percentage is refused, or null: numeric(5,2), greater than 0 and at most 100 (BR-02). */
function percentageIssue(text: string): string | null {
  const value = text.trim();
  if (value === '') return 'validation.required';
  if (!PERCENTAGE.test(value)) return 'validation.invalidFormat';
  const hundredths = toHundredths(value) ?? 0;
  return hundredths <= 0 || hundredths > PLAN_TOTAL_HUNDREDTHS
    ? 'validation.server.out_of_range'
    : null;
}

const percentage = z
  .string()
  .trim()
  .superRefine((value, ctx) => {
    const message = percentageIssue(value);
    if (message) ctx.addIssue({ code: 'custom', message });
  });

const WHOLE_RANGE: Readonly<Record<Exclude<TimingField, 'dueDate'>, number>> = {
  constructionPct: CONSTRUCTION_PCT_MAX,
  monthsAfterHandover: MONTHS_AFTER_HANDOVER_MAX,
};

/**
 * One row: the timing's own field is required and checked; the fields of other timings are
 * ignored and never sent, so switching the timing leaves no stale value in the request.
 */
const milestoneRowSchema = z
  .object({
    labelEn: label,
    labelAr: label,
    percentage,
    timing,
    dueDate: z.string(),
    constructionPct: z.string(),
    monthsAfterHandover: z.string(),
  })
  .superRefine((row, ctx) => {
    const field = TIMING_FIELD[row.timing];
    if (!field) return;
    const value = row[field].trim();
    const issue = (message: string) => ctx.addIssue({ code: 'custom', path: [field], message });
    if (value === '') return issue('validation.required');
    if (field === 'dueDate') {
      if (!z.iso.date().safeParse(value).success) issue('validation.invalidFormat');
      return;
    }
    if (!WHOLE.test(value)) return issue('validation.invalidFormat');
    const number = Number(value);
    if (number < 1 || number > WHOLE_RANGE[field]) issue('validation.server.out_of_range');
  })
  .transform((row): MilestoneInput => {
    const input: MilestoneInput = {
      labelEn: row.labelEn,
      labelAr: row.labelAr,
      percentage: row.percentage,
      timing: row.timing,
    };
    const field = TIMING_FIELD[row.timing];
    if (field === 'dueDate') input.dueDate = row.dueDate.trim();
    else if (field) input[field] = Number(row[field].trim());
    return input;
  });

/**
 * FR-DAT-07, BR-02: the editor's form. Its output is the body of POST and PUT …/payment-plans
 * (name and milestones in the order shown). The total must be exactly 100.00, checked only when
 * there are milestones and every percentage is valid, as the API does, so a wrong percentage
 * shows its own message and not a second one on the total.
 */
export const planFormSchema = z
  .object({
    name: z.string().trim().min(1).max(PAYMENT_PLAN_NAME_MAX),
    milestones: z
      .array(milestoneRowSchema)
      .min(1, { message: 'validation.server.empty' })
      .max(PLAN_MILESTONES_MAX),
  })
  .superRefine((plan, ctx) => {
    const rows = plan.milestones;
    if (rows.length === 0 || rows.some((row) => percentageIssue(row.percentage) !== null)) return;
    if (planTotal(rows).hundredths !== PLAN_TOTAL_HUNDREDTHS) {
      ctx.addIssue({
        code: 'custom',
        path: ['milestones'],
        message: 'validation.server.total_not_100',
      });
    }
  });

export type PlanFormValues = z.output<typeof planFormSchema>;

const ROW_FIELD =
  /^milestones\.\d+\.(labelEn|labelAr|percentage|timing|dueDate|constructionPct|monthsAfterHandover)$/;

/**
 * Where an issue of the API's VALIDATION_FAILED lands in the editor: name and a milestone row's
 * own field as they are, the plan-level rules (total_not_100, empty) on the list of milestones
 * ("milestones.root", react-hook-form's place for an array's own error), and anything else, such
 * as a whole row, nowhere (null), so the editor shows it as a form-level message.
 */
export function planIssueField(path: string): string | null {
  if (path === 'name' || ROW_FIELD.test(path)) return path;
  if (path === 'milestones') return 'milestones.root';
  return null;
}

/** FR-LOC-03: a milestone's label in the screen's language, or the other one when it is missing. */
export function milestoneLabel(
  milestone: { labelEn: string; labelAr: string | null },
  locale: string,
): string {
  const ar = milestone.labelAr?.trim() ?? '';
  const en = milestone.labelEn.trim();
  return locale === 'ar' ? ar || en : en || ar;
}
