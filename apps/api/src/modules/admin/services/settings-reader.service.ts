import { Injectable } from '@nestjs/common';
import type { DatabaseReader } from '../../../support/database/index.js';
import {
  AdminReadRepository,
  type SettingsRow,
} from '../models/repositories/admin-read.repository.js';

export type PlatformSettings = SettingsRow;

/** FR-ADM-06: the platform settings, read fresh each time so a change applies at once. */
@Injectable()
export class SettingsReader {
  constructor(private readonly repository: AdminReadRepository) {}

  get(reader?: DatabaseReader): Promise<PlatformSettings> {
    return this.repository.settings(reader);
  }
}
