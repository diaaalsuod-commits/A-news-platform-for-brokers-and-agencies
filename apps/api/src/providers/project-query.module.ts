import { Module } from '@nestjs/common';
import { DatabaseModule } from './database.module.js';
import { FilesModule } from './files.module.js';
import { AdminModule } from '../modules/admin/index.js';
import { ContentModule } from '../modules/content/index.js';
import { ProjectQueryController } from '../controllers/projects/project-query.controller.js';
import { ProjectQueryService } from '../services/projects/project-query.service.js';

/** PRJ, UNT (UC-02.4 to UC-02.7): owns no table; reads through content and admin. */
@Module({
  imports: [AdminModule, ContentModule, DatabaseModule, FilesModule],
  controllers: [ProjectQueryController],
  providers: [ProjectQueryService],
})
export class ProjectQueryModule {}
