import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { catalogPdfQueueName, type CatalogSnapshot } from '@reih/contracts';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { Queue } from 'bullmq';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { GenericContainer, type StartedTestContainer, Wait } from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { WorkerModule } from '../src/worker.module.js';
import { MAP_SOURCE } from '../src/worker.tokens.js';
import { arabicSnapshot, englishSnapshot, IMAGE_KEY, LOGO_KEY } from './fixtures.js';
import { LOCAL_MAP_STYLE, PNG } from './local-map.js';
import { readPdf } from './pdf-text.js';

/** The API's migrations create catalog_versions; the worker only has its own view of the table. */
const MIGRATIONS = join(import.meta.dirname, '../../api/src/database/migrations');

interface VersionRow {
  status: string;
  progress: number;
  attempts: number;
  pdf_path: string | null;
  error_message: string | null;
  generated_at: Date | null;
}

/**
 * The worker end to end: PostGIS with the API's migrations, Redis, real Chromium. A job on
 * "catalog-pdf" becomes a ready version with its PDF on disk, or a failed one with a code.
 */
describe('pdf worker (FR-CAT-05, FR-CAT-06, SRS 3.2)', () => {
  let postgres: StartedPostgreSqlContainer;
  let redis: StartedTestContainer;
  let db: pg.Pool;
  let queue: Queue;
  let filesDir: string;
  let close: () => Promise<void>;
  let userId: string;
  let readyLogged = false;

  beforeAll(async () => {
    [postgres, redis] = await Promise.all([
      new PostgreSqlContainer('postgis/postgis:16-3.4').start(),
      new GenericContainer('redis:7')
        .withExposedPorts(6379)
        .withWaitStrategy(Wait.forLogMessage('Ready to accept connections'))
        .start(),
    ]);
    db = new pg.Pool({ connectionString: postgres.getConnectionUri() });
    await migrate(drizzle({ client: db }), { migrationsFolder: MIGRATIONS });
    filesDir = mkdtempSync(join(tmpdir(), 'reih-worker-'));
    for (const key of [IMAGE_KEY, LOGO_KEY]) {
      mkdirSync(dirname(join(filesDir, key)), { recursive: true });
      writeFileSync(join(filesDir, key), PNG);
    }
    const redisUrl = `redis://${redis.getHost()}:${redis.getMappedPort(6379)}`;
    Object.assign(process.env, {
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      REDIS_URL: redisUrl,
      DATABASE_URL: postgres.getConnectionUri(),
      FILES_DIR: filesDir,
    });
    userId = randomUUID();
    await db.query(
      `INSERT INTO users (id, email, role, status, full_name) VALUES ($1, $2, 'data_operator', 'active', 'Worker Test')`,
      [userId, `worker-${userId.slice(0, 8)}@reih.test`],
    );
    const log = vi.spyOn(Logger.prototype, 'log');
    const moduleRef = await Test.createTestingModule({ imports: [WorkerModule] })
      .overrideProvider(MAP_SOURCE)
      .useValue({ style: LOCAL_MAP_STYLE, allowedOrigin: null })
      .compile();
    await moduleRef.init();
    readyLogged = log.mock.calls.some(([message]) => message === 'worker ready');
    log.mockRestore();
    close = () => moduleRef.close();
    queue = new Queue(catalogPdfQueueName, { connection: { url: redisUrl } });
  });

  afterAll(async () => {
    await queue?.close();
    await close?.();
    await db?.end();
    await Promise.all([postgres?.stop(), redis?.stop()]);
    if (filesDir) rmSync(filesDir, { recursive: true, force: true });
  });

  async function version(snapshot: CatalogSnapshot): Promise<string> {
    const catalogId = randomUUID();
    const id = randomUUID();
    await db.query('INSERT INTO catalogs (id, owner_id, title) VALUES ($1, $2, $3)', [
      catalogId,
      userId,
      snapshot.catalog.title,
    ]);
    await db.query(
      `INSERT INTO catalog_versions (id, catalog_id, version_no, snapshot, requested_by)
       VALUES ($1, $2, 1, $3, $4)`,
      [id, catalogId, JSON.stringify(snapshot), userId],
    );
    return id;
  }
  const row = async (id: string) =>
    (await db.query<VersionRow>('SELECT * FROM catalog_versions WHERE id = $1', [id]))
      .rows[0] as VersionRow;
  const settled = (id: string) =>
    vi.waitFor(
      async () => {
        const current = await row(id);
        expect(['ready', 'failed']).toContain(current.status);
        return current;
      },
      { timeout: 120_000, interval: 250 },
    );
  const enqueue = (id: string, attempts = 3) =>
    queue.add(
      catalogPdfQueueName,
      { catalogVersionId: id },
      {
        jobId: `${id}-0`,
        attempts,
        backoff: { type: 'fixed', delay: 100 },
      },
    );

  it('logs "worker ready" once Redis answers', () => {
    expect(readyLogged).toBe(true);
  });

  it('FR-CAT-05 a job becomes a ready version with its PDF stored atomically under catalog-pdfs/', async () => {
    const id = await version(arabicSnapshot());
    const seen: string[] = [];
    const watch = setInterval(() => {
      void row(id).then((current) => seen.push(`${current.status} ${current.progress}`));
    }, 50);
    await enqueue(id);
    const done = await settled(id);
    clearInterval(watch);
    expect(done).toMatchObject({
      status: 'ready',
      progress: 100,
      attempts: 1,
      pdf_path: `catalog-pdfs/${id}.pdf`,
      error_message: null,
    });
    expect(done.generated_at).toBeInstanceOf(Date);
    expect(seen.some((entry) => entry.startsWith('generating'))).toBe(true);
    const bytes = readFileSync(join(filesDir, done.pdf_path as string));
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    expect(existsSync(join(filesDir, '.tmp-pdf'))).toBe(true);
    const { pages } = await readPdf(new Uint8Array(bytes));
    expect(pages.length).toBeGreaterThanOrEqual(4);
  });

  it('SRS 3.2 a failing job is run three times, then its version is failed with a code', async () => {
    const snapshot = englishSnapshot();
    const gone = 'project-media/8d6c7e9a-9f0b-4c1d-8e2f-3a4b5c6d7e8f.png';
    snapshot.projects[0]!.images = [{ key: gone, title: 'Gone' }];
    snapshot.fileKeys = [...snapshot.fileKeys, gone];
    const id = await version(snapshot);
    await enqueue(id);
    const done = await settled(id);
    expect(done).toMatchObject({
      status: 'failed',
      attempts: 3,
      error_message: 'FILE_MISSING',
      pdf_path: null,
    });
    expect(existsSync(join(filesDir, `catalog-pdfs/${id}.pdf`))).toBe(false);
  });

  it('FR-CAT-06 a snapshot that is not valid fails at once, without retries', async () => {
    const id = await version({
      ...arabicSnapshot(),
      schemaVersion: 1,
    } as unknown as CatalogSnapshot);
    await enqueue(id);
    expect(await settled(id)).toMatchObject({
      status: 'failed',
      attempts: 1,
      error_message: 'SNAPSHOT_INVALID',
    });
  });

  it('FR-CAT-06 BR-11 a retried version is drawn again from the same frozen snapshot', async () => {
    const snapshot = englishSnapshot();
    const id = await version(snapshot);
    await enqueue(id);
    const first = await settled(id);
    const firstText = (
      await readPdf(new Uint8Array(readFileSync(join(filesDir, first.pdf_path as string))))
    ).pages
      .map((page) => page.text)
      .join(' ');
    expect(firstText).toContain('AED 2,180,000');

    // As the API's retry does: back to queued, same snapshot, a new job.
    await db.query("UPDATE catalog_versions SET status = 'queued', progress = 0 WHERE id = $1", [
      id,
    ]);
    await queue.add(
      catalogPdfQueueName,
      { catalogVersionId: id },
      { jobId: `${id}-1`, attempts: 3 },
    );
    await vi.waitFor(async () => expect((await row(id)).attempts).toBe(2), { timeout: 120_000 });
    const second = await settled(id);
    const secondText = (
      await readPdf(new Uint8Array(readFileSync(join(filesDir, second.pdf_path as string))))
    ).pages
      .map((page) => page.text)
      .join(' ');
    expect(secondText).toContain('AED 2,180,000');
    expect(secondText.replace(/\s+/g, ' ')).toBe(firstText.replace(/\s+/g, ' '));
  });

  it('FR-CAT-05 a job for a version that is already ready changes nothing', async () => {
    const id = await version(englishSnapshot());
    await db.query("UPDATE catalog_versions SET status = 'ready', progress = 100 WHERE id = $1", [
      id,
    ]);
    await enqueue(id);
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(await row(id)).toMatchObject({ status: 'ready', attempts: 0, pdf_path: null });
  });
});
