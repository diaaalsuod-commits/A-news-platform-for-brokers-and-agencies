import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../providers/database.module.js';
import { FilesModule } from '../../providers/files.module.js';
import { AdminModule } from '../../providers/admin.module.js';
import { AreasController } from './controllers/areas.controller.js';
import { DevelopersController } from './controllers/developers.controller.js';
import { MediaController } from './controllers/media.controller.js';
import { PaymentPlansController } from './controllers/payment-plans.controller.js';
import { UnitsController } from './controllers/units.controller.js';
import { ProjectsController } from './controllers/projects.controller.js';
import { ReferenceController } from './controllers/reference.controller.js';
import { SalesContactsController } from './controllers/sales-contacts.controller.js';
import { AreaService } from './services/area.service.js';
import { DeveloperService } from './services/developer.service.js';
import { MediaService } from './services/media.service.js';
import { PaymentPlanService } from './services/payment-plan.service.js';
import { UnitService } from './services/unit.service.js';
import { ProjectPublishingService } from './services/project-publishing.service.js';
import { ProjectService } from './services/project.service.js';
import { ProjectReadModel } from './services/project-read-model.service.js';
import { PublishGate } from './services/publish-gate.service.js';
import { ReferenceOptionsService } from './services/reference-options.service.js';
import { SalesContactReader } from './services/sales-contact-reader.service.js';
import { SalesContactService } from './services/sales-contact.service.js';
import { AreaRepository } from './models/repositories/area.repository.js';
import { DeveloperRepository } from './models/repositories/developer.repository.js';
import { MediaRepository } from './models/repositories/media.repository.js';
import { PaymentPlanRepository } from './models/repositories/payment-plan.repository.js';
import { UnitRepository } from './models/repositories/unit.repository.js';
import { ProjectReadRepository } from './models/repositories/project-read.repository.js';
import { ProjectRepository } from './models/repositories/project.repository.js';
import { SalesContactRepository } from './models/repositories/sales-contact.repository.js';

@Module({
  // docs/decisions.md (P4.1, P4.2, P4.4): content imports only admin (ReferenceDataReader for
  // amenities, unit references and the form options; SettingsReader for the stale threshold). The modules that read content import it.
  imports: [DatabaseModule, FilesModule, AdminModule],
  controllers: [
    DevelopersController,
    SalesContactsController,
    AreasController,
    ProjectsController,
    MediaController,
    PaymentPlansController,
    UnitsController,
    ReferenceController,
  ],
  providers: [
    DeveloperRepository,
    SalesContactRepository,
    AreaRepository,
    DeveloperService,
    SalesContactService,
    AreaService,
    SalesContactReader,
    ProjectRepository,
    PublishGate,
    ProjectService,
    ProjectPublishingService,
    MediaRepository,
    MediaService,
    ProjectReadRepository,
    ProjectReadModel,
    PaymentPlanRepository,
    PaymentPlanService,
    UnitRepository,
    UnitService,
    ReferenceOptionsService,
  ],
  exports: [SalesContactReader, ProjectReadModel],
})
export class ContentModule {}
