import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../providers/database.module.js';
import { FilesModule } from '../../providers/files.module.js';
import { AdminModule } from '../admin/index.js';
import { ContentModule } from '../content/index.js';
import { ProjectQueryController } from './controllers/project-query.controller.js';
import { ProjectQueryService } from './services/project-query.service.js';

/** PRJ, UNT (UC-02.4 to UC-02.7): owns no table; reads through content and admin. */
@Module({
  imports: [AdminModule, ContentModule, DatabaseModule, FilesModule],
  controllers: [ProjectQueryController],
  providers: [ProjectQueryService],
})
export class ProjectQueryModule {}
