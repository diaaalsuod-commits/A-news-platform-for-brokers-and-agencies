import { Body, Controller, Header, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import {
  idParamSchema,
  type RevealContactRequest,
  revealContactRequestSchema,
  type RevealedContact,
} from '@reih/contracts';
import { CurrentUser, Roles } from '../../middleware/roles.decorator.js';
import { RateLimit } from '../../middleware/rate-limit.js';
import {
  type RequestUser,
  type RequestWithUser,
  ZodValidationPipe,
} from '../../support/http/index.js';
import { RevealContactService } from '../../services/contacts/reveal-contact.service.js';
import { REVEAL_RATE_LIMIT } from '../../policies/contacts/rate-limits.policy.js';

/** FR-CNT-01, UC-02.8. The user and the agency of a reveal come from the session, never the body. */
@Roles('broker', 'agency_admin')
@Controller('contacts')
export class ContactController {
  constructor(private readonly contacts: RevealContactService) {}

  /** Without Redis nothing is revealed: numbers must not leave uncounted (NFR-08). */
  @RateLimit({
    name: 'contact-reveal',
    ...REVEAL_RATE_LIMIT,
    whenRedisDown: 'reject',
    // AuthGuard runs first, so the user is known.
    key: (request) => (request as RequestWithUser).user?.id ?? 'unknown',
  })
  @Post(':contactId/reveal')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  reveal(
    @CurrentUser() user: RequestUser,
    @Param('contactId', new ZodValidationPipe(idParamSchema)) contactId: string,
    @Body(new ZodValidationPipe(revealContactRequestSchema)) body: RevealContactRequest,
  ): Promise<RevealedContact> {
    return this.contacts.reveal(user, contactId, body.projectId);
  }
}
