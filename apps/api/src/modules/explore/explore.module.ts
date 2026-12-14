import { Module } from '@nestjs/common';
import { AdminModule } from '../admin/index.js';
import { ContentModule } from '../content/index.js';
import { ExploreController } from './controllers/explore.controller.js';
import { ExploreService } from './services/explore.service.js';

/** MAP, FLT (UC-02.1 to UC-02.3): owns no table; reads through content and admin. */
@Module({
  imports: [ContentModule, AdminModule],
  controllers: [ExploreController],
  providers: [ExploreService],
})
export class ExploreModule {}
