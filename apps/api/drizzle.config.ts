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
    // drops it: a table belongs in src/models/<area>/*.model.ts and nowhere else.
    './src/models/*/*.model.ts',
  ],
  out: './src/database/migrations',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
});
