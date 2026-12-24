import { Body, Controller, Headers, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  type AssistantMessageRequest,
  assistantMessageRequestSchema,
  type AssistantResponse,
} from '@reih/contracts';
import { userKey } from '../../middleware/rate-limit-keys.js';
import { RateLimit } from '../../middleware/rate-limit.js';
import { CurrentUser, Roles } from '../../middleware/roles.decorator.js';
import { ASSISTANT_LIMITS } from '../../policies/assistant/limits.policy.js';
import { AssistantService } from '../../services/assistant/assistant.service.js';
import { type RequestUser, ZodValidationPipe } from '../../support/http/index.js';
import { localeFromAcceptLanguage } from '../../support/localization/index.js';

/** UC-02.10, FR-AIA-01 to FR-AIA-07. The user comes from the session, never from the body. */
@Roles('broker', 'agency_admin')
@Controller('assistant')
export class AssistantController {
  constructor(private readonly assistant: AssistantService) {}

  /** FR-AIA-07: 30 an hour here; 100 a calendar day of Syria are counted by the service. */
  @RateLimit({
    name: 'assistant-hour',
    ...ASSISTANT_LIMITS.perHour,
    whenRedisDown: 'reject',
    key: userKey,
  })
  @Post('messages')
  @HttpCode(HttpStatus.OK)
  ask(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(assistantMessageRequestSchema)) body: AssistantMessageRequest,
    @Headers('accept-language') acceptLanguage: string | undefined,
  ): Promise<AssistantResponse> {
    return this.assistant.ask(user, body, localeFromAcceptLanguage(acceptLanguage));
  }
}
