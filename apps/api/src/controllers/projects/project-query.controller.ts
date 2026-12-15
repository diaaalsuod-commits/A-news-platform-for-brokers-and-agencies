import { Controller, Get, Headers, Param, Query } from '@nestjs/common';
import {
  idParamSchema,
  type ProjectCard,
  type ProjectDisplayQuery,
  projectDisplayQuerySchema,
  type ProjectUnitCard,
  type ProjectUnitListResponse,
  type ProjectUnitsQuery,
  projectUnitsQuerySchema,
} from '@reih/contracts';
import { Roles } from '../../middleware/roles.decorator.js';
import { ZodValidationPipe } from '../../support/http/index.js';
import { localeFromAcceptLanguage } from '../../support/localization/index.js';
import { ProjectQueryService } from '../../services/projects/project-query.service.js';

const id = new ZodValidationPipe(idParamSchema);
const display = new ZodValidationPipe(projectDisplayQuerySchema);

/**
 * UC-02.4 to UC-02.7: a published project, for the Broker and the Agency Admin. Projects are global
 * content, so nothing here is scoped to an agency. No answer carries a sales contact's phone,
 * WhatsApp or email (FR-CNT-01).
 */
@Roles('broker', 'agency_admin')
@Controller('projects')
export class ProjectQueryController {
  constructor(private readonly projects: ProjectQueryService) {}

  /** FR-PRJ-01 to FR-PRJ-07, FR-PRJ-09, FR-UNT-01 */
  @Get(':projectId')
  card(
    @Param('projectId', id) projectId: string,
    @Query(display) query: ProjectDisplayQuery,
    @Headers('accept-language') acceptLanguage: string | undefined,
  ): Promise<ProjectCard> {
    return this.projects.card(projectId, query, localeFromAcceptLanguage(acceptLanguage));
  }

  /** FR-UNT-03 */
  @Get(':projectId/units')
  units(
    @Param('projectId', id) projectId: string,
    @Query(new ZodValidationPipe(projectUnitsQuerySchema)) query: ProjectUnitsQuery,
    @Headers('accept-language') acceptLanguage: string | undefined,
  ): Promise<ProjectUnitListResponse> {
    return this.projects.units(projectId, query, localeFromAcceptLanguage(acceptLanguage));
  }

  /** FR-UNT-02 */
  @Get(':projectId/units/:unitId')
  unit(
    @Param('projectId', id) projectId: string,
    @Param('unitId', id) unitId: string,
    @Query(display) query: ProjectDisplayQuery,
    @Headers('accept-language') acceptLanguage: string | undefined,
  ): Promise<ProjectUnitCard> {
    return this.projects.unit(projectId, unitId, query, localeFromAcceptLanguage(acceptLanguage));
  }
}
