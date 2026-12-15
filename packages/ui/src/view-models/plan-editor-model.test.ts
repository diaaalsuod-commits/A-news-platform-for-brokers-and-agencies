import { createPaymentPlanRequestSchema, type PaymentPlan } from '@reih/contracts';
import { describe, expect, it } from 'vitest';
import {
  emptyMilestone,
  milestoneLabel,
  type MilestoneRow,
  moveRow,
  planDraft,
  planFormSchema,
  planIssueField,
  planTotal,
  TIMING_FIELD,
} from './plan-editor-model';

const row = (overrides: Partial<MilestoneRow> = {}): MilestoneRow => ({
  ...emptyMilestone(),
  labelEn: 'On booking',
  labelAr: 'عند الحجز',
  percentage: '100',
  timing: 'on_booking',
  ...overrides,
});

/**
 * Each refused path with the schema's own message key, or zod's issue code where the schema sets
 * none (the form's error map turns those into keys), in order.
 */
function issues(value: unknown): [string, string][] {
  const result = planFormSchema.safeParse(value);
  if (result.success) return [];
  return result.error.issues.map((issue) => [
    issue.path.join('.'),
    issue.message.startsWith('validation.') ? issue.message : issue.code,
  ]);
}

describe('plan editor (FR-DAT-07, BR-02)', () => {
  it('FR-DAT-07 each timing takes its one field, as the API', () => {
    expect(TIMING_FIELD).toEqual({
      on_booking: null,
      on_date: 'dueDate',
      construction_stage: 'constructionPct',
      on_handover: null,
      after_handover: 'monthsAfterHandover',
    });
  });

  it('a new plan starts with one empty row; a stored plan becomes text rows in seq order', () => {
    expect(planDraft()).toEqual({ name: '', milestones: [emptyMilestone()] });

    const plan: PaymentPlan = {
      id: '5a8f6b7c-bf8d-4c98-af06-9cbe4a6b7f06',
      projectId: '6b9a7c8d-ca9e-4da9-b017-adcf5b7c8a07',
      name: '60/40',
      isDefault: true,
      createdAt: '2026-11-15T08:00:00.000Z',
      updatedAt: '2026-11-15T08:00:00.000Z',
      milestones: [
        {
          seq: 2,
          labelEn: 'Stage',
          labelAr: null,
          percentage: '40.00',
          timing: 'construction_stage',
          dueDate: null,
          constructionPct: 50,
          monthsAfterHandover: null,
        },
        {
          seq: 1,
          labelEn: 'Booking',
          labelAr: 'الحجز',
          percentage: '60.00',
          timing: 'on_date',
          dueDate: '2027-01-31',
          constructionPct: null,
          monthsAfterHandover: null,
        },
      ],
    };
    expect(planDraft(plan)).toEqual({
      name: '60/40',
      milestones: [
        {
          ...row(),
          labelEn: 'Booking',
          labelAr: 'الحجز',
          percentage: '60.00',
          timing: 'on_date',
          dueDate: '2027-01-31',
        },
        {
          ...row(),
          labelEn: 'Stage',
          labelAr: '',
          percentage: '40.00',
          timing: 'construction_stage',
          constructionPct: '50',
        },
      ],
    });
  });

  it('moves a row up or down, and keeps the order at either end', () => {
    expect(moveRow(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveRow(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(moveRow(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
    expect(moveRow(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
    const rows = ['a', 'b'];
    expect(moveRow(rows, 0, 1)).not.toBe(rows);
    expect(rows).toEqual(['a', 'b']);
  });

  it('BR-02 the live total of 33.33 + 33.33 + 33.34 is exactly 100.00', () => {
    const total = planTotal([
      { percentage: '33.33' },
      { percentage: '33.33' },
      { percentage: '33.34' },
    ]);
    expect(total).toEqual({ hundredths: 10_000, text: '100.00', invalid: false, complete: true });
  });

  it('BR-02 the live total of 0.1 + 0.2 is 0.30, and a short total is not complete', () => {
    expect(planTotal([{ percentage: '0.1' }, { percentage: '0.2' }])).toEqual({
      hundredths: 30,
      text: '0.30',
      invalid: false,
      complete: false,
    });
  });

  it('BR-02 a percentage with three decimals is refused; the total still shows the others', () => {
    expect(planTotal([{ percentage: '33.333' }, { percentage: '66.67' }])).toEqual({
      hundredths: 6667,
      text: '66.67',
      invalid: true,
      complete: false,
    });
    expect(planTotal([])).toMatchObject({ text: '0.00', complete: false });
  });

  it("FR-DAT-07 a valid plan becomes the request body, with only each timing's own field", () => {
    const result = planFormSchema.parse({
      name: '  Plan A ',
      milestones: [
        // A stale value of another timing is dropped, never sent.
        row({ percentage: '33.33', timing: 'on_booking', dueDate: '2027-01-01' }),
        row({
          percentage: '33.33',
          timing: 'on_date',
          dueDate: '2027-06-30',
          constructionPct: '10',
        }),
        row({ percentage: '10', timing: 'construction_stage', constructionPct: ' 50 ' }),
        row({ percentage: '13.34', timing: 'after_handover', monthsAfterHandover: '12' }),
        row({ percentage: '10.00', timing: 'on_handover' }),
      ],
    });
    expect(result).toEqual({
      name: 'Plan A',
      milestones: [
        { labelEn: 'On booking', labelAr: 'عند الحجز', percentage: '33.33', timing: 'on_booking' },
        {
          labelEn: 'On booking',
          labelAr: 'عند الحجز',
          percentage: '33.33',
          timing: 'on_date',
          dueDate: '2027-06-30',
        },
        {
          labelEn: 'On booking',
          labelAr: 'عند الحجز',
          percentage: '10',
          timing: 'construction_stage',
          constructionPct: 50,
        },
        {
          labelEn: 'On booking',
          labelAr: 'عند الحجز',
          percentage: '13.34',
          timing: 'after_handover',
          monthsAfterHandover: 12,
        },
        { labelEn: 'On booking', labelAr: 'عند الحجز', percentage: '10.00', timing: 'on_handover' },
      ],
    });
    // The contract accepts it as it is.
    expect(createPaymentPlanRequestSchema.safeParse(result).success).toBe(true);
  });

  it('BR-02 a plan whose valid percentages do not add up to 100.00 is refused on milestones', () => {
    expect(
      issues({
        name: 'P',
        milestones: [row({ percentage: '33.33' }), row({ percentage: '66.66' })],
      }),
    ).toEqual([['milestones', 'validation.server.total_not_100']]);
  });

  it('BR-02 a percentage must be a number with at most two decimals, above 0 and at most 100', () => {
    const check = (percentage: string) => issues({ name: 'P', milestones: [row({ percentage })] });
    expect(check('')).toEqual([['milestones.0.percentage', 'validation.required']]);
    for (const text of ['33.333', 'abc', '1,5', '-1', '1000']) {
      expect(check(text), text).toEqual([['milestones.0.percentage', 'validation.invalidFormat']]);
    }
    for (const text of ['0', '0.00', '100.01', '999.99']) {
      expect(check(text), text).toEqual([
        ['milestones.0.percentage', 'validation.server.out_of_range'],
      ]);
    }
    expect(check('100.00')).toEqual([]);
  });

  it('FR-DAT-07 the timing is required, and so is its own field', () => {
    const check = (overrides: Partial<MilestoneRow>) =>
      issues({ name: 'P', milestones: [row(overrides)] });
    expect(check({ timing: '' })).toEqual([['milestones.0.timing', 'validation.required']]);
    expect(check({ timing: 'on_date' })).toEqual([['milestones.0.dueDate', 'validation.required']]);
    expect(check({ timing: 'construction_stage' })).toEqual([
      ['milestones.0.constructionPct', 'validation.required'],
    ]);
    expect(check({ timing: 'after_handover', monthsAfterHandover: '  ' })).toEqual([
      ['milestones.0.monthsAfterHandover', 'validation.required'],
    ]);
  });

  it('FR-DAT-07 a timing field out of its range or format is refused', () => {
    const check = (overrides: Partial<MilestoneRow>) =>
      issues({ name: 'P', milestones: [row(overrides)] });
    expect(check({ timing: 'on_date', dueDate: '31/01/2027' })).toEqual([
      ['milestones.0.dueDate', 'validation.invalidFormat'],
    ]);
    expect(check({ timing: 'construction_stage', constructionPct: '1.5' })).toEqual([
      ['milestones.0.constructionPct', 'validation.invalidFormat'],
    ]);
    for (const constructionPct of ['0', '101']) {
      expect(check({ timing: 'construction_stage', constructionPct })).toEqual([
        ['milestones.0.constructionPct', 'validation.server.out_of_range'],
      ]);
    }
    expect(check({ timing: 'after_handover', monthsAfterHandover: '121' })).toEqual([
      ['milestones.0.monthsAfterHandover', 'validation.server.out_of_range'],
    ]);
    expect(check({ timing: 'construction_stage', constructionPct: '100' })).toEqual([]);
    expect(check({ timing: 'after_handover', monthsAfterHandover: '120' })).toEqual([]);
  });

  it('FR-DAT-07 a plan needs a name, both labels, and at least one milestone', () => {
    expect(issues({ name: ' ', milestones: [row({ labelAr: '' })] }).map(([path]) => path)).toEqual(
      ['name', 'milestones.0.labelAr'],
    );
    expect(issues({ name: 'P', milestones: [] })).toEqual([
      ['milestones', 'validation.server.empty'],
    ]);
  });

  it('FR-DAT-07 fields the API refuses land on the same fields of the editor', () => {
    expect(planIssueField('name')).toBe('name');
    expect(planIssueField('milestones.0.percentage')).toBe('milestones.0.percentage');
    expect(planIssueField('milestones.12.dueDate')).toBe('milestones.12.dueDate');
    expect(planIssueField('milestones.1.monthsAfterHandover')).toBe(
      'milestones.1.monthsAfterHandover',
    );
    // BR-02 total_not_100 and empty name the list itself.
    expect(planIssueField('milestones')).toBe('milestones.root');
    for (const path of ['milestones.0', 'milestones.0.seq', 'isDefault', '']) {
      expect(planIssueField(path), path).toBeNull();
    }
  });

  it('FR-LOC-03 a milestone label falls back to the other language', () => {
    const both = { labelEn: 'On booking', labelAr: 'عند الحجز' };
    expect(milestoneLabel(both, 'en')).toBe('On booking');
    expect(milestoneLabel(both, 'ar')).toBe('عند الحجز');
    // A row stored before labelAr was required has none.
    expect(milestoneLabel({ labelEn: 'On booking', labelAr: null }, 'ar')).toBe('On booking');
    expect(milestoneLabel({ labelEn: 'On booking', labelAr: '  ' }, 'ar')).toBe('On booking');
  });
});
