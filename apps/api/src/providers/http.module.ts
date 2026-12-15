import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { DatabaseModule } from './database.module.js';
import { RedisModule } from './redis.module.js';
import { HealthController } from '../controllers/health/health.controller.js';
import { HealthService } from '../services/health/health.service.js';
import { HttpExceptionFilter } from '../middleware/http-exception.filter.js';
import { RateLimitModule } from '../middleware/rate-limit.js';

@Module({
  imports: [DatabaseModule, RedisModule, RateLimitModule],
  controllers: [HealthController],
  providers: [HealthService, { provide: APP_FILTER, useClass: HttpExceptionFilter }],
})
export class HttpModule {}
