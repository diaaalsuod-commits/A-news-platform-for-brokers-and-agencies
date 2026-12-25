import { Injectable } from '@nestjs/common';
import type { DatabaseReader } from '../../support/database/index.js';
import {
  type AvailableUnit,
  type AvailableUnitsFilter,
  type AvailableUnitsSort,
  type DeveloperFigures,
  type DistrictFigures,
  type FilterGovernorate,
  type NameCandidate,
  type NameKind,
  type NearbyDistrict,
  type PriceAndArea,
  type ProjectFigures,
  type PublishedMedia,
  type PublishedPaymentPlan,
  type PublishedProject,
  type PublishedProjectFilter,
  type PublishedProjectMarker,
  type PublishedSuggestions,
  type PublishedUnit,
  type PublishedUnitsQuery,
  type PublishedUnitSummary,
  ProjectReadRepository,
} from '../../repositories/content/project-read.repository.js';

export type {
  AvailableUnit,
  AvailableUnitsFilter,
  AvailableUnitsSort,
  DeveloperFigures,
  DistrictFigures,
  FilterGovernorate,
  NameCandidate,
  NameKind,
  NearbyDistrict,
  PriceAndArea,
  ProjectFigures,
  PublishedMedia,
  PublishedPaymentPlan,
  PublishedProject,
  PublishedProjectFilter,
  PublishedProjectMarker,
  PublishedSuggestions,
  PublishedUnit,
  PublishedUnitsQuery,
  PublishedUnitSummary,
};

/**
 * The content module's read side for explore, project-query and catalog (CLAUDE.md, module
 * table). Only published projects (BR-08) and only media with a recorded source and license
 * (BR-14); every query lives in content. The map, search and filter queries serve explore (Phase 5),
 * the project, unit and plan ones project-query (Phase 6). Those take the transaction of
 * DatabaseService.withSnapshot(), so one card is read from one state of the database.
 */
@Injectable()
export class ProjectReadModel {
  constructor(private readonly repository: ProjectReadRepository) {}

  /** The project, or null when there is none or it is not published. */
  findPublished(projectId: string, reader?: DatabaseReader): Promise<PublishedProject | null> {
    return this.repository.findPublished(projectId, reader);
  }

  /** Its licensed media by display order; empty when the project is not published. */
  listPublishedMedia(projectId: string, reader?: DatabaseReader): Promise<PublishedMedia[]> {
    return this.repository.listPublishedMedia(projectId, reader);
  }

  /** FR-PRJ-02, FR-UNT-01: counts and price ranges; zero and null when it is not published. */
  unitSummary(projectId: string, reader?: DatabaseReader): Promise<PublishedUnitSummary> {
    return this.repository.unitSummary(projectId, reader);
  }

  /** FR-UNT-03: one page of its units, with their number. */
  listPublishedUnits(
    query: PublishedUnitsQuery,
    reader?: DatabaseReader,
  ): Promise<{ items: PublishedUnit[]; total: number }> {
    return this.repository.listPublishedUnits(query, reader);
  }

  /** FR-UNT-02: one of its units, or null. Its floor plan is in listPublishedMedia (unitId). */
  findPublishedUnit(
    projectId: string,
    unitId: string,
    reader?: DatabaseReader,
  ): Promise<PublishedUnit | null> {
    return this.repository.findPublishedUnit(projectId, unitId, reader);
  }

  /** FR-PRJ-05: its payment plans, the default first. */
  listPublishedPlans(projectId: string, reader?: DatabaseReader): Promise<PublishedPaymentPlan[]> {
    return this.repository.listPublishedPlans(projectId, reader);
  }

  /** FR-MAP-04: the published projects inside the box that match the filters (BR-08, BR-09). */
  findInBounds(filter: PublishedProjectFilter): Promise<PublishedProjectMarker[]> {
    return this.repository.findInBounds(filter);
  }

  /** FR-FLT-09: the number findInBounds would return. */
  countInBounds(filter: PublishedProjectFilter): Promise<number> {
    return this.repository.countInBounds(filter);
  }

  /** FR-FLT-01: projects, districts and developers matching q, at most `limit` of each. */
  suggest(q: string, limit: number): Promise<PublishedSuggestions> {
    return this.repository.suggest(q, limit);
  }

  /** FR-FLT-02: the offered governorates with their offered districts. */
  listFilterAreas(): Promise<FilterGovernorate[]> {
    return this.repository.listFilterAreas();
  }

  /** FR-FLT-03: the developers that have a published project. */
  listFilterDevelopers(): Promise<{ id: string; nameAr: string; nameEn: string }[]> {
    return this.repository.listFilterDevelopers();
  }

  /** FR-FLT-07: ids of property types and layouts used by available units of published projects. */
  usedUnitReferenceIds(): Promise<{ propertyTypeIds: string[]; layoutIds: string[] }> {
    return this.repository.usedUnitReferenceIds();
  }

  /** FR-AIA-01: the first available units that match across projects, and how many there are. */
  searchAvailableUnits(
    filter: AvailableUnitsFilter,
    sort: AvailableUnitsSort,
    limit: number,
  ): Promise<{ items: AvailableUnit[]; total: number }> {
    return this.repository.searchAvailableUnits(filter, sort, limit);
  }

  /** FR-AIA-04: published projects and their available units, for each district that has a match. */
  figuresByDistrict(filter: AvailableUnitsFilter): Promise<DistrictFigures[]> {
    return this.repository.figuresByDistrict(filter);
  }

  /** FR-AIA-04: the matching projects, those with the most units first. */
  figuresByProject(filter: AvailableUnitsFilter, limit: number): Promise<ProjectFigures[]> {
    return this.repository.figuresByProject(filter, limit);
  }

  /** FR-AIA-04: their developers, those with the most projects first, and how many there are. */
  figuresByDeveloper(
    filter: AvailableUnitsFilter,
    limit: number,
  ): Promise<{ items: DeveloperFigures[]; total: number }> {
    return this.repository.figuresByDeveloper(filter, limit);
  }

  /** The highest price of an available unit, to notice an amount in old pounds. */
  highestAvailablePrice(): Promise<string | null> {
    return this.repository.highestAvailablePrice();
  }

  /** FR-AIA-05: stored names that may be the one a broker wrote, the same letters first. */
  nameCandidates(kind: NameKind, text: string, limit: number): Promise<NameCandidate[]> {
    return this.repository.nameCandidates(kind, text, limit);
  }

  /** BR-17: whether a text of the language model names a published project. */
  namesProject(text: string): Promise<boolean> {
    return this.repository.namesProject(text);
  }

  /** FR-AIA-03: the nearest offered districts within the distance. */
  nearbyDistricts(districtId: string, meters: number, limit: number): Promise<NearbyDistrict[]> {
    return this.repository.nearbyDistricts(districtId, meters, limit);
  }

  /**
   * FR-CAT-04: project names whatever the status, for the catalog items of a project that is no
   * longer published. Names only (BR-08 keeps everything else of such a project hidden).
   */
  projectNames(
    projectIds: readonly string[],
    reader?: DatabaseReader,
  ): Promise<Map<string, { nameAr: string; nameEn: string }>> {
    return this.repository.projectNames(projectIds, reader);
  }

  /** FR-CAT-04: unit numbers whatever the project's status, for the same catalog items. */
  unitNumbers(unitIds: readonly string[], reader?: DatabaseReader): Promise<Map<string, string>> {
    return this.repository.unitNumbers(unitIds, reader);
  }
}
