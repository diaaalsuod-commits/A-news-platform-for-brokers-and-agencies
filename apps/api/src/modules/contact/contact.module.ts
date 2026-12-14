import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../shared/database/index.js';
import { AgencyModule } from '../agency/index.js';
import { ContentModule } from '../content/index.js';
import { ContactController } from './controllers/contact.controller.js';
import { RevealContactService } from './services/reveal-contact.service.js';
import { ContactRevealRepository } from './models/repositories/contact-reveal.repository.js';

/** CNT (UC-02.8): owns contact_reveals; contacts come from content, the agency's status from agency. */
@Module({
  imports: [AgencyModule, ContentModule, DatabaseModule],
  controllers: [ContactController],
  providers: [ContactRevealRepository, RevealContactService],
})
export class ContactModule {}
