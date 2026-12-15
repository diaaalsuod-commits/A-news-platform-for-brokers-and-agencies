import { Controller, Get, Headers, Query } from '@nestjs/common';
import {
  type MapFilterOptionsResponse,
  type MapProjectsCountResponse,
  type MapProjectsQuery,
  mapProjectsQuerySchema,
  type MapProjectsResponse,
  type SearchQuery,
  searchQuerySchema,
  type SearchResponse,
} from '@reih/contracts';
import { Roles } from '../../middleware/roles.decorator.js';
import { ZodValidationPipe } from '../../support/http/index.js';
import { localeFromAcceptLanguage } from '../../support/localization/index.js';
import { ExploreService } from '../../services/explore/explore.service.js';

const mapQuery = new ZodValidationPipe(mapProjectsQuerySchema);

/**
 * UC-02.1 to UC-02.3: the map explorer's reads for the Broker and the Agency Admin. Published
 * projects are global content, so nothing here is scoped to an agency.
 */
@Roles('broker', 'agency_admin')
@Controller()
export class ExploreController {
  constructor(private readonly explore: ExploreService) {}

  /** FR-MAP-01 to FR-MAP-04: a GeoJSON FeatureCollection of the box, with its total (FR-FLT-09). */
  @Get('map/projects')
  projects(
    @Query(mapQuery) query: MapProjectsQuery,
    @Headers('accept-language') acceptLanguage: string | undefined,
  ): Promise<MapProjectsResponse> {
    return this.explore.projects(query, localeFromAcceptLanguage(acceptLanguage));
  }

  /** FR-FLT-09: "Show N projects" for a filter popover before it applies. */
  @Get('map/projects/count')
  count(@Query(mapQuery) query: MapProjectsQuery): Promise<MapProjectsCountResponse> {
    return this.explore.count(query);
  }

  /** FR-FLT-02, FR-FLT-03, FR-FLT-07 */
  @Get('map/filter-options')
  filterOptions(): Promise<MapFilterOptionsResponse> {
    return this.explore.filterOptions();
  }

  /** FR-FLT-01: the text is read from q, whose value is never logged. */
  @Get('search')
  search(
    @Query(new ZodValidationPipe(searchQuerySchema)) query: SearchQuery,
  ): Promise<SearchResponse> {
    return this.explore.search(query.q);
  }
}
