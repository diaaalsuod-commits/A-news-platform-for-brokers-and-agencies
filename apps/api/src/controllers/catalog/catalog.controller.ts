import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  type AddCatalogItemRequest,
  addCatalogItemRequestSchema,
  type CatalogDetail,
  type CatalogItemAdded,
  type CatalogListQuery,
  catalogListQuerySchema,
  type CatalogListResponse,
  type CatalogSummary,
  type CatalogVersion,
  type CreateCatalogRequest,
  createCatalogRequestSchema,
  type DuplicateCatalogRequest,
  duplicateCatalogRequestSchema,
  idParamSchema,
  type ReorderCatalogItemsRequest,
  reorderCatalogItemsRequestSchema,
  type UpdateCatalogItemRequest,
  updateCatalogItemRequestSchema,
  type UpdateCatalogRequest,
  updateCatalogRequestSchema,
} from '@reih/contracts';
import { z } from 'zod';
import { CurrentUser, Roles } from '../../middleware/roles.decorator.js';
import { type RequestUser, ZodValidationPipe } from '../../support/http/index.js';
import { localeFromAcceptLanguage } from '../../support/localization/index.js';
import { CatalogService } from '../../services/catalog/catalog.service.js';

const id = new ZodValidationPipe(idParamSchema);
const versionNo = new ZodValidationPipe(z.coerce.number().int().min(1).max(2_147_483_647));

/**
 * UC-03.1 to UC-03.7 (FR-CAT-01 to FR-CAT-07). Every route works on the caller's own catalogs only
 * (BR-12): another user's catalog is not found. Names follow Accept-Language; the PDF follows the
 * catalog's own language setting.
 */
@Roles('broker', 'agency_admin')
@Controller('catalogs')
export class CatalogController {
  constructor(private readonly catalogs: CatalogService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(createCatalogRequestSchema)) body: CreateCatalogRequest,
  ): Promise<CatalogSummary> {
    return this.catalogs.create(user, body);
  }

  @Get()
  list(
    @CurrentUser() user: RequestUser,
    @Query(new ZodValidationPipe(catalogListQuerySchema)) query: CatalogListQuery,
  ): Promise<CatalogListResponse> {
    return this.catalogs.list(user, query);
  }

  @Get(':catalogId')
  detail(
    @CurrentUser() user: RequestUser,
    @Param('catalogId', id) catalogId: string,
    @Headers('accept-language') acceptLanguage: string | undefined,
  ): Promise<CatalogDetail> {
    return this.catalogs.detail(user, catalogId, localeFromAcceptLanguage(acceptLanguage));
  }

  @Patch(':catalogId')
  update(
    @CurrentUser() user: RequestUser,
    @Param('catalogId', id) catalogId: string,
    @Body(new ZodValidationPipe(updateCatalogRequestSchema)) body: UpdateCatalogRequest,
  ): Promise<CatalogSummary> {
    return this.catalogs.update(user, catalogId, body);
  }

  @Delete(':catalogId')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: RequestUser,
    @Param('catalogId', id) catalogId: string,
  ): Promise<void> {
    return this.catalogs.remove(user, catalogId);
  }

  @Post(':catalogId/duplicate')
  @HttpCode(HttpStatus.CREATED)
  duplicate(
    @CurrentUser() user: RequestUser,
    @Param('catalogId', id) catalogId: string,
    @Body(new ZodValidationPipe(duplicateCatalogRequestSchema)) body: DuplicateCatalogRequest,
  ): Promise<CatalogSummary> {
    return this.catalogs.duplicate(user, catalogId, body);
  }

  @Post(':catalogId/items')
  @HttpCode(HttpStatus.CREATED)
  addItem(
    @CurrentUser() user: RequestUser,
    @Param('catalogId', id) catalogId: string,
    @Body(new ZodValidationPipe(addCatalogItemRequestSchema)) body: AddCatalogItemRequest,
  ): Promise<CatalogItemAdded> {
    return this.catalogs.addItem(user, catalogId, body);
  }

  @Put(':catalogId/items/order')
  @HttpCode(HttpStatus.NO_CONTENT)
  reorder(
    @CurrentUser() user: RequestUser,
    @Param('catalogId', id) catalogId: string,
    @Body(new ZodValidationPipe(reorderCatalogItemsRequestSchema)) body: ReorderCatalogItemsRequest,
  ): Promise<void> {
    return this.catalogs.reorder(user, catalogId, body);
  }

  @Patch(':catalogId/items/:itemId')
  @HttpCode(HttpStatus.NO_CONTENT)
  updateItem(
    @CurrentUser() user: RequestUser,
    @Param('catalogId', id) catalogId: string,
    @Param('itemId', id) itemId: string,
    @Body(new ZodValidationPipe(updateCatalogItemRequestSchema)) body: UpdateCatalogItemRequest,
  ): Promise<void> {
    return this.catalogs.updateItem(user, catalogId, itemId, body);
  }

  @Delete(':catalogId/items/:itemId')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeItem(
    @CurrentUser() user: RequestUser,
    @Param('catalogId', id) catalogId: string,
    @Param('itemId', id) itemId: string,
  ): Promise<void> {
    return this.catalogs.removeItem(user, catalogId, itemId);
  }

  /** FR-CAT-05: 202, the version is queued; the PDF is made in the background. */
  @Post(':catalogId/generate')
  @HttpCode(HttpStatus.ACCEPTED)
  generate(
    @CurrentUser() user: RequestUser,
    @Param('catalogId', id) catalogId: string,
  ): Promise<CatalogVersion> {
    return this.catalogs.generate(user, catalogId);
  }

  /** SRS 3.3: the builder reads this every 2 seconds while a version runs. */
  @Get(':catalogId/versions/:versionNo')
  version(
    @CurrentUser() user: RequestUser,
    @Param('catalogId', id) catalogId: string,
    @Param('versionNo', versionNo) number: number,
  ): Promise<CatalogVersion> {
    return this.catalogs.version(user, catalogId, number);
  }

  @Post(':catalogId/versions/:versionNo/retry')
  @HttpCode(HttpStatus.ACCEPTED)
  retry(
    @CurrentUser() user: RequestUser,
    @Param('catalogId', id) catalogId: string,
    @Param('versionNo', versionNo) number: number,
  ): Promise<CatalogVersion> {
    return this.catalogs.retry(user, catalogId, number);
  }
}
