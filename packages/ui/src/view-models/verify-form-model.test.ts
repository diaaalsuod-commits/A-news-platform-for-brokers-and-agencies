import { describe, expect, it } from 'vitest';
import { verifyFormDefaults, verifyFormSchema } from './verify-form-model';

describe('Verify form (FR-DAT-10)', () => {
  it("FR-DAT-10 starts on today's day in Syria, with source and notes empty", () => {
    // 21:30 UTC is already the next day in Syria (UTC+3).
    expect(verifyFormDefaults(new Date('2026-12-03T21:30:00Z'))).toEqual({
      date: '2026-12-04',
      source: '',
      notes: '',
    });
    expect(verifyFormDefaults(new Date('2026-12-03T20:59:00Z')).date).toBe('2026-12-03');
  });

  it('FR-DAT-10 accepts today and earlier days, refuses a later one', () => {
    const schema = verifyFormSchema(() => '2026-12-03');
    expect(schema.safeParse({ date: '2026-12-03', source: 'Call with developer' }).success).toBe(
      true,
    );
    expect(schema.safeParse({ date: '2025-01-15', source: 'Price list' }).success).toBe(true);
    const later = schema.safeParse({ date: '2026-12-04', source: 'Call' });
    expect(later.success).toBe(false);
    expect(later.error?.issues).toEqual([
      expect.objectContaining({ path: ['date'], message: 'validation.dateInFuture' }),
    ]);
  });

  it('FR-DAT-10 needs a source, and sends empty notes as null', () => {
    const schema = verifyFormSchema(() => '2026-12-03');
    expect(schema.safeParse({ date: '2026-12-01', source: '   ' }).success).toBe(false);
    expect(schema.parse({ date: '2026-12-01', source: ' Site visit ', notes: '' })).toEqual({
      date: '2026-12-01',
      source: 'Site visit',
      notes: null,
    });
  });
});
