import { Logger as NestLogger, Module } from '@nestjs/common';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Redis } from 'ioredis';
import { LoggerModule } from 'nestjs-pino';
import pg from 'pg';
import { VersionRepository } from './database/versions.repository.js';
import { filesRoot, parseEnv, type Env } from './env.js';
import { CatalogPdfProcessor } from './jobs/catalog-pdf.processor.js';
import { fontsDir, vendorDir } from './render/assets.js';
import { PageServer } from './render/page-server.js';
import { type MapSource, PlaywrightRenderer } from './render/renderer.js';
import { PdfFiles } from './storage/pdf-files.js';
import { WorkerService } from './worker.service.js';
import { DB_POOL, ENV, MAP_SOURCE, REDIS } from './worker.tokens.js';

const envProvider = { provide: ENV, useFactory: () => parseEnv(process.env) };

@Module({
  imports: [
    LoggerModule.forRootAsync({
      providers: [envProvider],
      inject: [ENV],
      useFactory: (env: Env) => ({
        pinoHttp: {
          level: env.LOG_LEVEL,
          ...(env.NODE_ENV === 'development' ? { transport: { target: 'pino-pretty' } } : {}),
        },
      }),
    }),
  ],
  providers: [
    envProvider,
    {
      provide: REDIS,
      inject: [ENV],
      useFactory: (env: Env) => {
        // BullMQ workers need maxRetriesPerRequest: null, so the connection is ready for them.
        const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
        // Keep retrying while Redis is away; ping waits for the connection.
        redis.on('error', (error: Error) => new NestLogger('Redis').warn(error.message));
        return redis;
      },
    },
    {
      provide: DB_POOL,
      inject: [ENV],
      useFactory: (env: Env) => new pg.Pool({ connectionString: env.DATABASE_URL, max: 2 }),
    },
    {
      provide: VersionRepository,
      inject: [DB_POOL],
      useFactory: (pool: pg.Pool) => new VersionRepository(drizzle({ client: pool })),
    },
    {
      provide: PdfFiles,
      inject: [ENV],
      useFactory: (env: Env) => new PdfFiles(filesRoot(env.FILES_DIR)),
    },
    {
      provide: MAP_SOURCE,
      inject: [ENV],
      useFactory: (env: Env): MapSource => ({
        style: env.MAP_STYLE_URL,
        allowedOrigin: new URL(env.MAP_STYLE_URL).origin,
      }),
    },
    {
      provide: PlaywrightRenderer,
      inject: [ENV, MAP_SOURCE],
      useFactory: (env: Env, maps: MapSource) =>
        new PlaywrightRenderer(
          new PageServer({ filesRoot: filesRoot(env.FILES_DIR), fontsDir, vendorDir }),
          maps,
        ),
    },
    {
      provide: CatalogPdfProcessor,
      inject: [VersionRepository, PlaywrightRenderer, PdfFiles],
      useFactory: (versions: VersionRepository, renderer: PlaywrightRenderer, files: PdfFiles) =>
        new CatalogPdfProcessor(versions, renderer, files),
    },
    WorkerService,
  ],
})
export class WorkerModule {}
