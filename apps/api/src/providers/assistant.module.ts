import { Module } from '@nestjs/common';
import { AssistantController } from '../controllers/assistant/assistant.controller.js';
import { AssistantService } from '../services/assistant/assistant.service.js';
import { ConversationStore } from '../services/assistant/conversation.store.js';
import { DataAnswerService } from '../services/assistant/data-answer.service.js';
import { ProjectAnswerService } from '../services/assistant/project-answer.service.js';
import { UnitAnswerService } from '../services/assistant/unit-answer.service.js';
import { AdminModule } from './admin.module.js';
import { AgencyModule } from './agency.module.js';
import { ContentModule } from './content.module.js';
import { DatabaseModule } from './database.module.js';
import { LlmModule } from './llm.module.js';
import { RedisModule } from './redis.module.js';

/** AIA (UC-02.10): owns no table; reads through content, admin and agency. */
@Module({
  imports: [AdminModule, AgencyModule, ContentModule, DatabaseModule, LlmModule, RedisModule],
  controllers: [AssistantController],
  providers: [
    AssistantService,
    ConversationStore,
    DataAnswerService,
    ProjectAnswerService,
    UnitAnswerService,
  ],
})
export class AssistantModule {}
