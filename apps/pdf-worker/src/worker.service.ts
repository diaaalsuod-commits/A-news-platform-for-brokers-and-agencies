import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import type { Worker } from 'bullmq';
import { Redis } from 'ioredis';
import type pg from 'pg';
import type { Env } from './env.js';
import { CatalogPdfProcessor } from './jobs/catalog-pdf.processor.js';
import { PlaywrightRenderer } from './render/renderer.js';
import { PdfFiles } from './storage/pdf-files.js';
import { DB_POOL, ENV, REDIS } from './worker.tokens.js';

/** Starts the "catalog-pdf" consumer once Redis answers, and stops it cleanly. */
@Injectable()
export class WorkerService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(WorkerService.name);
  private worker: Worker | null = null;

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(DB_POOL) private readonly pool: pg.Pool,
    private readonly processor: CatalogPdfProcessor,
    private readonly renderer: PlaywrightRenderer,
    private readonly files: PdfFiles,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.redis.ping();
    const removed = await this.files.sweepTemp();
    if (removed > 0) this.logger.log({ removed }, 'leftover temporary PDF files removed');
    this.worker = this.processor.start(this.env.REDIS_URL);
    this.logger.log('worker ready');
  }

  /** The job that runs is finished first; then Chromium, Redis and the database are let go. */
  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
    await this.renderer.close();
    this.redis.disconnect();
    await this.pool.end();
  }
}
