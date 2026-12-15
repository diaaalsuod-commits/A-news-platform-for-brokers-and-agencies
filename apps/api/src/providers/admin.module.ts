import { Module } from '@nestjs/common';
import { AgencyModule } from './agency.module.js';
import { IdentityModule } from '../modules/identity/index.js';
import { DatabaseModule } from './database.module.js';
import { AdminAgenciesController } from '../controllers/admin/admin-agencies.controller.js';
import { AdminCurrenciesController } from '../controllers/admin/admin-currencies.controller.js';
import { AdminInvitationsController } from '../controllers/admin/admin-invitations.controller.js';
import { AdminReferenceController } from '../controllers/admin/admin-reference.controller.js';
import { AdminSettingsController } from '../controllers/admin/admin-settings.controller.js';
import { AdminStaffController } from '../controllers/admin/admin-staff.controller.js';
import { CurrenciesController } from '../controllers/admin/currencies.controller.js';
import { AgencyOnboardingService } from '../services/admin/agency-onboarding.service.js';
import { CurrencyService } from '../services/admin/currency.service.js';
import { RatesReader } from '../services/admin/rates-reader.service.js';
import { ReferenceDataReader } from '../services/admin/reference-data-reader.service.js';
import { ReferenceDataService } from '../services/admin/reference-data.service.js';
import { SettingsReader } from '../services/admin/settings-reader.service.js';
import { SettingsService } from '../services/admin/settings.service.js';
import { AdminReadRepository } from '../repositories/admin/admin-read.repository.js';
import { CurrencyRepository } from '../repositories/admin/currency.repository.js';
import { ReferenceDataRepository } from '../repositories/admin/reference-data.repository.js';
import { SettingsRepository } from '../repositories/admin/settings.repository.js';

@Module({
  // docs/decisions.md (P3.1): admin -> agency -> identity, one way. SettingsReader and RatesReader
  // are bound to identity's ports and must never depend on an identity provider.
  imports: [DatabaseModule, AgencyModule, IdentityModule],
  controllers: [
    CurrenciesController,
    AdminAgenciesController,
    AdminStaffController,
    AdminInvitationsController,
    AdminReferenceController,
    AdminCurrenciesController,
    AdminSettingsController,
  ],
  providers: [
    AdminReadRepository,
    CurrencyRepository,
    ReferenceDataRepository,
    SettingsRepository,
    SettingsReader,
    RatesReader,
    ReferenceDataReader,
    ReferenceDataService,
    CurrencyService,
    SettingsService,
    AgencyOnboardingService,
  ],
  exports: [SettingsReader, RatesReader, ReferenceDataReader],
})
export class AdminModule {}
