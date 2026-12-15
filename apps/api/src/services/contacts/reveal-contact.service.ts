import { HttpStatus, Injectable } from '@nestjs/common';
import type { RevealedContact } from '@reih/contracts';
import { AgencyService } from '../../modules/agency/index.js';
import { SalesContactReader } from '../../modules/content/index.js';
import { AppError, type RequestUser } from '../../support/http/index.js';
import { refusalOf } from '../../policies/contacts/reveal.policy.js';
import { ContactRevealRepository } from '../../repositories/contacts/contact-reveal.repository.js';

/** UC-02.8: the one way a sales contact's numbers reach a broker (FR-CNT-01, BR-10). */
@Injectable()
export class RevealContactService {
  constructor(
    private readonly contacts: SalesContactReader,
    private readonly agencies: AgencyService,
    private readonly reveals: ContactRevealRepository,
  ) {}

  /**
   * The reveal is logged before anything is returned: when the log cannot be written, the request
   * fails and the numbers stay here. A refusal is not a reveal and writes no row.
   */
  async reveal(user: RequestUser, contactId: string, projectId: string): Promise<RevealedContact> {
    const { agencyId } = user;
    const [agencyActive, contact] = await Promise.all([
      agencyId === null ? false : this.agencies.isActive(agencyId),
      this.contacts.findForProject(contactId, projectId),
    ]);
    const refusal = refusalOf({ agencyActive, contactAvailable: contact !== null });
    if (refusal || agencyId === null || contact === null) {
      throw new AppError(refusal ?? 'FORBIDDEN', HttpStatus.FORBIDDEN);
    }

    const revealedAt = await this.reveals.add({
      userId: user.id,
      agencyId,
      salesContactId: contactId,
      projectId,
    });
    return {
      contactId,
      projectId,
      fullName: contact.fullName,
      title: contact.title,
      languages: contact.languages,
      phone: contact.phone,
      whatsapp: contact.whatsapp,
      email: contact.email,
      revealedAt: revealedAt.toISOString(),
    };
  }
}
