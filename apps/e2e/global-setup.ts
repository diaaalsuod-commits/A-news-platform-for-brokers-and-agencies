import { clearRateLimits } from './rate-limits';
import { MAILPIT_API } from './tests/support';

/**
 * Fails early, with the fix, when the Docker services are not running. Then, only on a local stack
 * (not production, both apps on *.localhost, Redis on this machine), clears the API's rate limit
 * counters in the local Redis, so a second run within 15 minutes is not refused with 429;
 * job queues and other keys stay as they are.
 */
export default async function globalSetup(): Promise<void> {
  try {
    const response = await fetch(`${MAILPIT_API}/info`);
    if (!response.ok) throw new Error(`status ${response.status}`);
  } catch (error) {
    throw new Error(
      `Mailpit is not reachable at ${MAILPIT_API} (${String(error)}). Run "docker compose up -d" first.`,
      { cause: error },
    );
  }
  clearRateLimits('*');
}
