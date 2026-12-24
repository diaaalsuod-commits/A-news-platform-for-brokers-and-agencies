import { Injectable } from '@nestjs/common';
import type { AssistantModelOutput } from '@reih/contracts';
import { ReferenceDataReader, SettingsReader } from '../admin/index.js';
import { isStale, ProjectReadModel } from '../content/index.js';
import {
  type ProjectFacts,
  projectText,
  unknownText,
} from '../../policies/assistant/answer-text.policy.js';
import { DatabaseService } from '../../support/database/index.js';
import { marketDate, money, pickName } from '../../support/localization/index.js';
import { type Answer, textAnswer } from './answer.js';
import type { Display } from './unit-answer.service.js';

/** FR-AIA-04: what is stored about one published project. Never a sales contact (FR-AIA-05). */
@Injectable()
export class ProjectAnswerService {
  constructor(
    private readonly database: DatabaseService,
    private readonly readModel: ProjectReadModel,
    private readonly reference: ReferenceDataReader,
    private readonly settings: SettingsReader,
  ) {}

  async answer(
    projectId: string,
    topic: AssistantModelOutput['topic'],
    display: Display,
  ): Promise<Answer> {
    const { language } = display;
    const facts = await this.facts(projectId, display);
    // Unpublished since the conversation began (BR-08).
    if (!facts) return textAnswer('NO_RESULTS', unknownText('project', language));
    return textAnswer('PROJECT_INFO', projectText(topic, facts, language), {
      project: { id: projectId, name: facts.name },
    });
  }

  /** Read on one snapshot of the database, as the project card is. */
  private facts(projectId: string, { language, rate }: Display): Promise<ProjectFacts | null> {
    return this.database.withSnapshot(async (tx) => {
      const project = await this.readModel.findPublished(projectId, tx);
      if (!project) return null;
      const summary = await this.readModel.unitSummary(projectId, tx);
      const plans = await this.readModel.listPublishedPlans(projectId, tx);
      const { staleThresholdDays } = await this.settings.get(tx);
      const amenities = await this.reference.findByIds('amenities', project.amenityIds, tx);
      const plan = plans.find(({ isDefault }) => isDefault);
      return {
        name: pickName(project, language),
        stage: project.stage,
        expectedLaunch: project.expectedLaunchDate,
        expectedHandover: project.expectedHandover,
        actualHandover: project.actualHandoverDate,
        developer: pickName(project.developer, language),
        ownership: project.ownershipType,
        serviceCharge:
          project.serviceChargeSypPerSqm === null
            ? null
            : money(project.serviceChargeSypPerSqm, { rate }),
        amenities: amenities.map((amenity) => pickName(amenity, language)),
        plan: plan
          ? {
              name: plan.name,
              milestones: plan.milestones.map((milestone) => ({
                ...milestone,
                label: pickName({ nameAr: milestone.labelAr, nameEn: milestone.labelEn }, language),
              })),
            }
          : null,
        prices: summary.price && {
          min: money(summary.price.min, { rate }),
          max: money(summary.price.max, { rate }),
          available: summary.available,
        },
        verifiedOn: marketDate(project.lastVerifiedAt),
        stale: isStale(project.lastVerifiedAt, staleThresholdDays, new Date()),
      };
    });
  }
}
