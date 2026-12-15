import { isAbsolute, resolve } from 'node:path';
import { z } from 'zod';

/** The map style the screens use (packages/ui/src/map/tiles.ts); replaceable behind this name. */
export const DEFAULT_MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  FILES_DIR: z.string().min(1),
  // Blank (as copied from .env.example) means the default.
  MAP_STYLE_URL: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.url({ protocol: /^https$/ }).default(DEFAULT_MAP_STYLE_URL),
  ),
});

export type Env = z.infer<typeof envSchema>;

export class EnvValidationError extends Error {
  override readonly name = 'EnvValidationError';
}

/** Throws when a variable is missing or invalid. The message names variables, never their values. */
export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);
  if (result.success) {
    return result.data;
  }
  const names = [...new Set(result.error.issues.map((issue) => issue.path.join('.')))];
  throw new EnvValidationError(
    `Invalid environment. Missing or invalid variables: ${names.join(', ')}`,
  );
}

/**
 * The API and the worker must use the same folder. A relative FILES_DIR is relative to apps/api, as
 * the README says for the API (which resolves it from its own working directory), whatever folder
 * the worker runs from. This file is one level below apps/pdf-worker in src/ and in dist/ alike.
 */
export function filesRoot(filesDir: string): string {
  return isAbsolute(filesDir) ? filesDir : resolve(import.meta.dirname, '../../api', filesDir);
}
