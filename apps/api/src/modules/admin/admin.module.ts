import { Module } from '@nestjs/common';
import { AgencyModule } from '../../providers/agency.module.js';
import { IdentityModule } from '../identity/index.js';
import { DatabaseModule } from '../../providers/database.module.js';
import { AdminAgenciesController } from './controllers/admin-agencies.controller.js';
import { AdminCurrenciesController } from './controllers/admin-currencies.controller.js';
import { AdminInvitationsController } from './controllers/admin-invitations.controller.js';
import { AdminReferenceController } from './controllers/admin-reference.controller.js';
import { AdminSettingsController } from './controllers/admin-settings.controller.js';
import { AdminStaffController } from './controllers/admin-staff.controller.js';
import { CurrenciesController } from './controllers/currencies.controller.js';
import { AgencyOnboardingService } from './services/agency-onboarding.service.js';
import { CurrencyService } from './services/currency.service.js';
import { RatesReader } from './services/rates-reader.service.js';
import { ReferenceDataReader } from './services/reference-data-reader.service.js';
import { ReferenceDataService } from './services/reference-data.service.js';
import { SettingsReader } from './services/settings-reader.service.js';
import { SettingsService } from './services/settings.service.js';
import { AdminReadRepository } from './models/repositories/admin-read.repository.js';
import { CurrencyRepository } from './models/repositories/currency.repository.js';
import { ReferenceDataRepository } from './models/repositories/reference-data.repository.js';
import { SettingsRepository } from './models/repositories/settings.repository.js';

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
