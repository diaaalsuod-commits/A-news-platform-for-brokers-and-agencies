import { Module } from '@nestjs/common';
import { AdminModule } from './admin.module.js';
import { AgencyModule } from './agency.module.js';
import { ContentModule } from './content.module.js';
import { DatabaseModule } from './database.module.js';
import { FilesModule } from './files.module.js';
import { IdentityModule } from './identity.module.js';
import { QueueModule } from './queue.module.js';
import { CatalogController } from '../controllers/catalog/catalog.controller.js';
import { CatalogService } from '../services/catalog/catalog.service.js';
import { CatalogRepository } from '../repositories/catalog/catalog.repository.js';

/**
 * CAT (UC-03): owns catalogs, catalog_items and catalog_versions. Projects come from content, names
 * and rates from admin, branding from agency, the broker's profile from auth; PDFs are made by the
 * PDF worker from the jobs this area puts on the "catalog-pdf" queue.
 */
@Module({
  imports: [
    AdminModule,
    AgencyModule,
    ContentModule,
    DatabaseModule,
    FilesModule,
    IdentityModule,
    QueueModule,
  ],
  controllers: [CatalogController],
  providers: [CatalogRepository, CatalogService],
})
export class CatalogModule {}
