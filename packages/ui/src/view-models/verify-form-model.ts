import { verifyProjectRequestSchema } from '@reih/contracts';
import { marketToday } from '../utils/format';

/**
 * FR-DAT-10: the Verify form is the contract's body (a date, a required source, optional notes)
 * plus what the screen adds: the date is no later than today in Syria, which the API checks again
 * (400 date: in_future). today is read at each check, so a dialog left open past midnight still
 * follows the Syria day.
 */
export function verifyFormSchema(today: () => string = () => marketToday()) {
  return verifyProjectRequestSchema.refine((value) => value.date <= today(), {
    path: ['date'],
    message: 'validation.dateInFuture',
  });
}

/** Today's day in Syria by default; the source and notes start empty. */
export function verifyFormDefaults(now: Date = new Date()) {
  return { date: marketToday(now), source: '', notes: '' };
}
