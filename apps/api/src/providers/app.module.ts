import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { ContentPortsModule } from './content-ports.module.js';
import { IdentityPortsModule } from './identity-ports.module.js';
import { AdminModule } from './admin.module.js';
import { AgencyModule } from './agency.module.js';
import { AssistantModule } from './assistant.module.js';
import { CatalogModule } from './catalog.module.js';
import { ContactModule } from './contact.module.js';
import { ContentModule } from './content.module.js';
import { ExploreModule } from './explore.module.js';
import { FavoritesModule } from './favorites.module.js';
import { IdentityModule } from './identity.module.js';
import { ProjectQueryModule } from './project-query.module.js';
import { AuditModule } from './audit.module.js';
import { ConfigModule } from './config.module.js';
import { ENV, type Env } from '../config/index.js';
import { EventsModule } from './events.module.js';
import type { DestinationStream } from 'pino';
import {
  buildPinoHttpOptions,
  LOG_DESTINATION,
  LogDestinationModule,
} from '../support/http/index.js';
import { HttpModule } from './http.module.js';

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
    AssistantModule,
  ],
})
export class AppModule {}
