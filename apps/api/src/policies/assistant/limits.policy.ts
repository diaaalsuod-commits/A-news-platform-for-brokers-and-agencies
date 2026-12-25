import { marketDate } from '@reih/contracts';

/** FR-AIA-07: per user. The hour is a fixed window; the day is the calendar day of Syria (NFR-06). */
export const ASSISTANT_LIMITS = {
  perHour: { limit: 30, windowSeconds: 60 * 60 },
  perDay: 100,
} as const;

/** FR-AIA-02 */
export const CONVERSATION_SECONDS = 30 * 60;

/** Exchanges of general chat that are kept, and sent with the next message (NFR-18). */
export const CHAT_MEMORY = 3;

/** The day a user's messages are counted in. */
export const userDay = (now: Date): string => marketDate(now);

/** The day the provider counts its calls in: it starts at midnight in California. */
export function providerDay(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** When the provider's next day begins: the first full hour on which its date is another one. */
export function nextProviderDay(now: Date): Date {
  const HOUR = 60 * 60 * 1000;
  let time = Math.floor(now.getTime() / HOUR) * HOUR + HOUR;
  while (providerDay(new Date(time)) === providerDay(now)) time += HOUR;
  return new Date(time);
}
