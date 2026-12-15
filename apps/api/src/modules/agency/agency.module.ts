import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/index.js';
import { DatabaseModule } from '../../providers/database.module.js';
import { FilesModule } from '../../providers/files.module.js';
import { AgencyBrandingController } from './controllers/agency-branding.controller.js';
import { AgencyInvitationsController } from './controllers/agency-invitations.controller.js';
import { AgencyMembersController } from './controllers/agency-members.controller.js';
import { AgencyMembersService } from './services/agency-members.service.js';
import { AgencyService } from './services/agency.service.js';
import { AgencyRepository } from './models/repositories/agency.repository.js';
import { BrandingRepository } from './models/repositories/branding.repository.js';

@Module({
  // docs/decisions.md (P3.1): admin -> agency -> identity, one way. AgencyService backs identity's
  // AgencyStatusPort, so it must never depend on an identity provider; AgencyMembersService does.
  imports: [DatabaseModule, FilesModule, IdentityModule],
  controllers: [AgencyBrandingController, AgencyMembersController, AgencyInvitationsController],
  providers: [AgencyRepository, BrandingRepository, AgencyService, AgencyMembersService],
  exports: [AgencyService],
})
export class AgencyModule {}
