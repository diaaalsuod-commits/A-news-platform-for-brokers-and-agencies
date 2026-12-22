import type { INestApplication } from '@nestjs/common';
import type { Express } from 'express';
import { securityHeaders } from './middleware/security-headers.js';

export const API_PREFIX = 'api/v1';

/** Shared by main.ts and the API tests, so both run the same application. */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix(API_PREFIX);
  app.enableShutdownHooks();
  // Caddy is the one proxy in front of the API. Without this, the rate limiter sees Caddy's address
  // for every caller and counts them all as one.
  const express = app.getHttpAdapter().getInstance() as Express;
  express.set('trust proxy', 1);
  // NFR-08: the answers do not name the framework, and all carry the same security headers.
  express.disable('x-powered-by');
  app.use(securityHeaders);
}
