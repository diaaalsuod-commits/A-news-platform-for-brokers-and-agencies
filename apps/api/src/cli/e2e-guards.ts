import { SeedRefused } from '../database/seeders/seed-helpers.js';

interface E2eGuardEnv {
  NODE_ENV: string;
  APP_URL: string;
  OPS_URL: string;
  DATABASE_URL: string;
  REDIS_URL: string;
}

const LOCAL_HOST_SUFFIX = '.localhost';
/** URL.hostname keeps the brackets of an IPv6 address. */
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

const hostnameOf = (url: string): string | null => {
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
};

const isLocalWebApp = (url: string): boolean =>
  hostnameOf(url)?.endsWith(LOCAL_HOST_SUFFIX) ?? false;

const isOnThisMachine = (url: string): boolean => {
  const host = hostnameOf(url);
  return host !== null && (LOOPBACK_HOSTS.has(host) || host.endsWith(LOCAL_HOST_SUFFIX));
};

/**
 * The end-to-end helpers create test accounts, send real invitation emails and read the database,
 * so they run only on a local development stack: never in production, both web apps on *.localhost,
 * and the database and Redis on this machine. The messages name variables, never their values,
 * because a database URL carries its password.
 */
export function assertE2eAllowed(env: E2eGuardEnv): void {
  if (env.NODE_ENV === 'production') {
    throw new SeedRefused('The e2e commands never run when NODE_ENV is production.');
  }
  if (!isLocalWebApp(env.APP_URL) || !isLocalWebApp(env.OPS_URL)) {
    throw new SeedRefused(
      `The e2e commands run only when APP_URL and OPS_URL are on a host ending with "${LOCAL_HOST_SUFFIX}".`,
    );
  }
  for (const name of ['DATABASE_URL', 'REDIS_URL'] as const) {
    if (!isOnThisMachine(env[name])) {
      throw new SeedRefused(
        `The e2e commands run only when ${name} points at this machine ` +
          `(localhost, 127.0.0.1, [::1] or a host ending with "${LOCAL_HOST_SUFFIX}").`,
      );
    }
  }
}
