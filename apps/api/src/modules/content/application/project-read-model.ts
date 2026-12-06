import { Injectable } from '@nestjs/common';
import {
  type FilterEmirate,
  type PublishedMedia,
  type PublishedProject,
  type PublishedProjectFilter,
  type PublishedProjectMarker,
  type PublishedSuggestions,
  ProjectReadRepository,
} from '../infrastructure/project-read.repository.js';

export type {
  FilterEmirate,
  PublishedMedia,
  PublishedProject,
  PublishedProjectFilter,
  PublishedProjectMarker,
  PublishedSuggestions,
};

/**
 * The content module's read side for explore, project-query and catalog (CLAUDE.md, module
 * table). Only published projects (BR-08) and only media with a recorded source and license
 * (BR-14); every query lives in content. The map, search and filter queries serve explore (Phase 5).
 */
@Injectable()
export class ProjectReadModel {
  constructor(private readonly repository: ProjectReadRepository) {}

  /** The project, or null when there is none or it is not published. */
  findPublished(projectId: string): Promise<PublishedProject | null> {
    return this.repository.findPublished(projectId);
  }

  /** Its licensed media by display order; empty when the project is not published. */
  listPublishedMedia(projectId: string): Promise<PublishedMedia[]> {
    return this.repository.listPublishedMedia(projectId);
  }

  /** FR-MAP-04: the published projects inside the box that match the filters (BR-08, BR-09). */
  findInBounds(filter: PublishedProjectFilter): Promise<PublishedProjectMarker[]> {
    return this.repository.findInBounds(filter);
  }

  /** FR-FLT-09: the number findInBounds would return. */
  countInBounds(filter: PublishedProjectFilter): Promise<number> {
    return this.repository.countInBounds(filter);
  }

  /** FR-FLT-01: projects, communities and developers matching q, at most `limit` of each. */
  suggest(q: string, limit: number): Promise<PublishedSuggestions> {
    return this.repository.suggest(q, limit);
  }

  /** FR-FLT-02: the offered emirates with their offered communities. */
  listFilterAreas(): Promise<FilterEmirate[]> {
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
}
