import { Module } from '@nestjs/common';
import { DatabaseModule } from './database.module.js';
import { FilesModule } from './files.module.js';
import { AdminModule } from './admin.module.js';
import { AreasController } from '../controllers/content/areas.controller.js';
import { DevelopersController } from '../controllers/content/developers.controller.js';
import { MediaController } from '../controllers/content/media.controller.js';
import { PaymentPlansController } from '../controllers/content/payment-plans.controller.js';
import { UnitsController } from '../controllers/content/units.controller.js';
import { ProjectsController } from '../controllers/content/projects.controller.js';
import { ReferenceController } from '../controllers/content/reference.controller.js';
import { SalesContactsController } from '../controllers/content/sales-contacts.controller.js';
import { AreaService } from '../services/content/area.service.js';
import { DeveloperService } from '../services/content/developer.service.js';
import { MediaService } from '../services/content/media.service.js';
import { PaymentPlanService } from '../services/content/payment-plan.service.js';
import { UnitService } from '../services/content/unit.service.js';
import { ProjectPublishingService } from '../services/content/project-publishing.service.js';
import { ProjectService } from '../services/content/project.service.js';
import { ProjectReadModel } from '../services/content/project-read-model.service.js';
import { PublishGate } from '../services/content/publish-gate.service.js';
import { ReferenceOptionsService } from '../services/content/reference-options.service.js';
import { SalesContactReader } from '../services/content/sales-contact-reader.service.js';
import { SalesContactService } from '../services/content/sales-contact.service.js';
import { AreaRepository } from '../repositories/content/area.repository.js';
import { DeveloperRepository } from '../repositories/content/developer.repository.js';
import { MediaRepository } from '../repositories/content/media.repository.js';
import { PaymentPlanRepository } from '../repositories/content/payment-plan.repository.js';
import { UnitRepository } from '../repositories/content/unit.repository.js';
import { ProjectReadRepository } from '../repositories/content/project-read.repository.js';
import { ProjectRepository } from '../repositories/content/project.repository.js';
import { SalesContactRepository } from '../repositories/content/sales-contact.repository.js';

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
