import { Module } from '@nestjs/common';
import { IdentityModule } from '../modules/identity/index.js';
import { DatabaseModule } from './database.module.js';
import { FilesModule } from './files.module.js';
import { AgencyBrandingController } from '../controllers/agency/agency-branding.controller.js';
import { AgencyInvitationsController } from '../controllers/agency/agency-invitations.controller.js';
import { AgencyMembersController } from '../controllers/agency/agency-members.controller.js';
import { AgencyMembersService } from '../services/agency/agency-members.service.js';
import { AgencyService } from '../services/agency/agency.service.js';
import { AgencyRepository } from '../repositories/agency/agency.repository.js';
import { BrandingRepository } from '../repositories/agency/branding.repository.js';

@Module({
  // docs/decisions.md (P3.1): admin -> agency -> identity, one way. AgencyService backs identity's
  // AgencyStatusPort, so it must never depend on an identity provider; AgencyMembersService does.
  imports: [DatabaseModule, FilesModule, IdentityModule],
  controllers: [AgencyBrandingController, AgencyMembersController, AgencyInvitationsController],
  providers: [AgencyRepository, BrandingRepository, AgencyService, AgencyMembersService],
  exports: [AgencyService],
})
export class AgencyModule {}
