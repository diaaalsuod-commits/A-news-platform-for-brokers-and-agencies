import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import {
  readSeedReferences,
  seedAdminReference,
  seedDemoExchangeRates,
} from '../database/seeders/admin.seeder.js';
import {
  DEMO_PROJECT_COUNT,
  FULL_LOAD_SIZE,
  type LoadSeedSize,
  seedAreas,
  seedDemoContent,
  seedLoadContent,
} from '../database/seeders/content.seeder.js';
import { seedDemoAgencies } from '../database/seeders/agency.seeder.js';
import {
  createFirstPlatformAdmin,
  ensureSeedOperator,
  seedDemoAgencyUsers,
  setSeededUserPassword,
} from '../database/seeders/auth.seeder.js';
import type { Env } from '../config/index.js';
import type { SeedDb } from '../database/seeders/seed-helpers.js';
import { FileStorage } from '../support/files/index.js';
import { SeedRefused } from '../database/seeders/seed-helpers.js';
import { assertDemoSeedAllowed, assertLoadSeedAllowed } from './seed-guards.js';

export const seedCommands = ['reference', 'admin', 'demo', 'load', 'load-password'] as const;
export type SeedCommand = (typeof seedCommands)[number];

/** The broker the k6 scripts log in as (perf/lib.js). */
export const LOAD_USER_EMAIL = 'broker1@sandline.reih-demo.test';

export interface SeedOptions {
  log?: (message: string) => void;
  /** Tests use a small size. The commands always use the full one. */
  loadSize?: LoadSeedSize;
}

async function seedReference(db: SeedDb): Promise<void> {
  await seedAdminReference(db);
  await seedAreas(db);
}

/**
 * D-02, P3.2: two fictional agencies with branding, and, when DEMO_USER_PASSWORD is set, an Agency
 * Admin and two brokers in each who log in with it. Never in production, even with
 * ALLOW_DEMO_SEED=true: these users share a known password (docs/decisions.md, P3.2).
 */
async function seedDemoTeams(
  db: SeedDb,
  env: Env,
  operatorId: string,
  log: (message: string) => void,
): Promise<void> {
  if (env.NODE_ENV === 'production') {
    log('Demo agencies and their users are never created in production; skipped.');
    return;
  }
  const demoAgencies = await seedDemoAgencies(db, operatorId);
  if (!env.DEMO_USER_PASSWORD) {
    log(
      `Demo agencies are in place (${demoAgencies.length}) without users: ` +
        'set DEMO_USER_PASSWORD to add their logins.',
    );
    return;
  }
  const emails = await seedDemoAgencyUsers(db, demoAgencies, env.DEMO_USER_PASSWORD);
  log(
    `Demo agencies are in place (${demoAgencies.length}), with ${emails.length} users ` +
      'who log in with DEMO_USER_PASSWORD.',
  );
}

export async function runSeedCommand(
  command: SeedCommand,
  env: Env,
  { log = () => {}, loadSize = FULL_LOAD_SIZE }: SeedOptions = {},
): Promise<void> {
  // Refuse before connecting to anything.
  if (command === 'demo') assertDemoSeedAllowed(env);
  if (command === 'load') assertLoadSeedAllowed(env);
  if (command === 'load-password') assertLoadSeedAllowed(env, 'db:seed:load-password');

  const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
  const db: SeedDb = drizzle({ client: pool });

  try {
    if (command === 'admin') {
      await createFirstPlatformAdmin(db, {
        email: env.FIRST_ADMIN_EMAIL,
        password: env.FIRST_ADMIN_PASSWORD,
      });
      log('The first Platform Admin was created.');
      return;
    }

    if (command === 'load-password') {
      if (!env.DEMO_USER_PASSWORD) {
        throw new SeedRefused('db:seed:load-password needs DEMO_USER_PASSWORD in the environment.');
      }
      await setSeededUserPassword(db, LOAD_USER_EMAIL, env.DEMO_USER_PASSWORD);
      log(`${LOAD_USER_EMAIL} now logs in with DEMO_USER_PASSWORD.`);
      return;
    }

    // Demo and load content point at the reference data, and seeding it again changes nothing.
    await seedReference(db);
    log('Reference data is in place.');
    if (command === 'reference') {
      return;
    }

    const operatorId = await ensureSeedOperator(db);
    const references = await readSeedReferences(db);
    const storage = new FileStorage(env);

    if (command === 'demo') {
      await seedDemoExchangeRates(db, operatorId);
      await seedDemoContent(db, { operatorId, references, storage });
      log(`Demo data is in place: ${DEMO_PROJECT_COUNT} published projects.`);
      await seedDemoTeams(db, env, operatorId, log);
      return;
    }

    await seedLoadContent(db, {
      operatorId,
      references,
      storage,
      size: loadSize,
      onProgress: (done, total) => {
        if (done % 500 === 0 || done === total) {
          log(`Load data: ${done} of ${total} projects.`);
        }
      },
    });
    log(`Load data is in place: ${loadSize.projects} projects, ${loadSize.units} units.`);
  } finally {
    await pool.end();
  }
}
