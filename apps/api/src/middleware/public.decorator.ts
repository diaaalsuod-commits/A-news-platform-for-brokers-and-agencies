import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';

/**
 * Marks an endpoint that needs no login. Only auth endpoints, health and the signed file downloads may
 * use it (docs/decisions.md, 2026-11-07).
 */
export const Public = () => SetMetadata(IS_PUBLIC, true);
