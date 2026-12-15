import { Inject, Injectable } from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DATABASE } from '../../support/database/index.js';
import { contactReveals } from '../../models/contacts/contact-reveal.model.js';

export interface NewReveal {
  userId: string;
  agencyId: string;
  salesContactId: string;
  projectId: string;
}

/** FR-CNT-01: the log of reveals, kept 12 months (NFR-11). */
@Injectable()
export class ContactRevealRepository {
  constructor(@Inject(DATABASE) private readonly db: NodePgDatabase) {}

  /** Records one reveal and returns its time. */
  async add(reveal: NewReveal): Promise<Date> {
    const [row] = await this.db
      .insert(contactReveals)
      .values(reveal)
      .returning({ revealedAt: contactReveals.revealedAt });
    return (row as { revealedAt: Date }).revealedAt;
  }
}
