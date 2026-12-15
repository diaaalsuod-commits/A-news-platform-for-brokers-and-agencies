import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { ContentPortsModule } from './content-ports.module.js';
import { IdentityPortsModule } from './identity-ports.module.js';
import { AdminModule } from './modules/admin/index.js';
import { AgencyModule } from './modules/agency/index.js';
import { CatalogModule } from './modules/catalog/index.js';
import { ContactModule } from './providers/contact.module.js';
import { ContentModule } from './modules/content/index.js';
import { ExploreModule } from './modules/explore/index.js';
import { FavoritesModule } from './modules/favorites/index.js';
import { IdentityModule } from './modules/identity/index.js';
import { ProjectQueryModule } from './modules/project-query/index.js';
import { AuditModule } from './shared/audit/index.js';
import { ConfigModule } from './providers/config.module.js';
import { ENV, type Env } from './config/index.js';
import { EventsModule } from './providers/events.module.js';
import type { DestinationStream } from 'pino';
import {
  buildPinoHttpOptions,
  HttpModule,
  LOG_DESTINATION,
  LogDestinationModule,
} from './shared/http/index.js';

@Module({
  imports: [
    ConfigModule,
    LoggerModule.forRootAsync({
      imports: [ConfigModule, LogDestinationModule],
      inject: [ENV, LOG_DESTINATION],
      useFactory: (env: Env, destination: DestinationStream) => {
        const options = buildPinoHttpOptions(env);
        // pino-pretty in development is a transport, and pino accepts a transport or a stream, not both.
        return { pinoHttp: options.transport ? options : [options, destination] };
      },
    }),
    EventsModule,
    HttpModule,
    AuditModule,
    IdentityModule,
    IdentityPortsModule,
    AgencyModule,
    AdminModule,
    ContentModule,
    ContentPortsModule,
    ExploreModule,
    ProjectQueryModule,
    ContactModule,
    CatalogModule,
    FavoritesModule,
  ],
})
export class AppModule {}
