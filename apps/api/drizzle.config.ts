import { existsSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

// pnpm db:migrate runs from apps/api. A DATABASE_URL already in the environment wins.
const ENV_FILE = '../../.env';
if (!process.env.DATABASE_URL && existsSync(ENV_FILE)) {
  process.loadEnvFile(ENV_FILE);
}

export default defineConfig({
  dialect: 'postgresql',
  // fk-targets.ts stays out on purpose: its stand-ins must not become tables.
  schema: [
    './src/support/database/enums.ts',
    // A table that no glob finds looks deleted to drizzle-kit, which would then write a migration that
    // drops it: a schema file belongs in models/schema/ and nowhere else.
    './src/modules/*/models/schema/*.schema.ts',
    // The layered layout of docs/plans/laravel-mvc.md; the glob above goes at its cleanup.
    './src/models/*/*.model.ts',
    './src/shared/audit/audit.schema.ts',
  ],
  out: './src/database/migrations',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
});
