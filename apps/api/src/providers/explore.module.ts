import { Module } from '@nestjs/common';
import { AdminModule } from '../modules/admin/index.js';
import { ContentModule } from '../modules/content/index.js';
import { ExploreController } from '../controllers/explore/explore.controller.js';
import { ExploreService } from '../services/explore/explore.service.js';

/** MAP, FLT (UC-02.1 to UC-02.3): owns no table; reads through content and admin. */
@Module({
  imports: [ContentModule, AdminModule],
  controllers: [ExploreController],
  providers: [ExploreService],
})
export class ExploreModule {}
