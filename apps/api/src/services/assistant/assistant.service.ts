import { randomUUID } from 'node:crypto';
import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import {
  type AssistantMessageRequest,
  type AssistantModelOutput,
  type AssistantResponse,
  marketToday,
} from '@reih/contracts';
import { type Locale, messages } from '@reih/i18n';
import { RatesReader, ReferenceDataReader } from '../admin/index.js';
import { AgencyService } from '../agency/index.js';
import { type NameCandidate, ProjectReadModel } from '../content/index.js';
import {
  currencyText,
  fixedText,
  unknownText,
  whichText,
} from '../../policies/assistant/answer-text.policy.js';
import {
  mergeSearch,
  type NamedRef,
  type PlaceRef,
  type Search,
  searchByName,
} from '../../policies/assistant/conversation.policy.js';
import { withSaidCurrency } from '../../policies/assistant/currency-words.policy.js';
import { checkedReply, firstSentences } from '../../policies/assistant/chat-reply.policy.js';
import { CHAT_MEMORY } from '../../policies/assistant/limits.policy.js';
import { maskContacts } from '../../policies/assistant/masking.policy.js';
import { modelOutput } from '../../policies/assistant/model-output.policy.js';
import { matchName } from '../../policies/assistant/name-match.policy.js';
import { placeName } from '../../policies/assistant/place-synonyms.policy.js';
import { mayBeOldPounds, toSypRange } from '../../policies/assistant/price.policy.js';
import {
  promptInput,
  promptToday,
  systemPrompt,
} from '../../policies/assistant/system-prompt.policy.js';
import { AppError, type RequestUser } from '../../support/http/index.js';
import { askModels, LLM_MODELS, type LlmModels } from '../../support/llm/index.js';
import { pickName } from '../../support/localization/index.js';
import { type Answer, textAnswer } from './answer.js';
import {
  type Asked,
  type AskedName,
  type ChatExchange,
  type Conversation,
  ConversationStore,
} from './conversation.store.js';
import { ProjectAnswerService } from './project-answer.service.js';
import { type Display, UnitAnswerService } from './unit-answer.service.js';

/** More than are ever offered, so that a close second is always seen. */
const CANDIDATES = 5;
const UNITS_OF_POUNDS = ['OLD_POUND', 'NEW_POUND'] as const;

/** An answer, with what it changes of the conversation; null leaves it as it was. */
interface Turn {
  answer: Answer;
  next: Partial<Conversation> | null;
}

/**
 * UC-02.10: a broker's message becomes filters, and the filters an answer. The language model does the
 * first half only and never sees data. Its own words are shown in general chat alone, checked and marked as
 * such (BR-17, NFR-18).
 */
@Injectable()
export class AssistantService {
  private readonly logger = new Logger(AssistantService.name);

  constructor(
    @Inject(LLM_MODELS) private readonly models: LlmModels,
    private readonly store: ConversationStore,
    private readonly agencies: AgencyService,
    private readonly readModel: ProjectReadModel,
    private readonly reference: ReferenceDataReader,
    private readonly rates: RatesReader,
    private readonly units: UnitAnswerService,
    private readonly projects: ProjectAnswerService,
  ) {}

  async ask(
    user: RequestUser,
    request: AssistantMessageRequest,
    language: Locale,
  ): Promise<AssistantResponse> {
    if (user.agencyId === null) throw new AppError('FORBIDDEN', HttpStatus.FORBIDDEN);
    // BR-13: a session may outlive its agency's suspension by a moment.
    if (!(await this.agencies.isActive(user.agencyId))) {
      throw new AppError('AGENCY_SUSPENDED', HttpStatus.FORBIDDEN);
    }
    if (request.message !== undefined) await this.store.countMessage(user.id, new Date());

    const conversationId = request.conversationId ?? randomUUID();
    const before = await this.store.load(user.id, conversationId);
    const display: Display = { language, rate: await this.rates.latest(request.currency) };
    const { answer, next } =
      request.message === undefined
        ? await this.choose(before, request.choiceId ?? '', display)
        : await this.read(before, request.message, display);
    // Saved again even when nothing changed: 30 minutes count from the last message (FR-AIA-02).
    await this.store.save(user.id, conversationId, { ...before, ...next });

    const { text, ...rest } = answer;
    return { conversationId, ...rest, ...text };
  }

  // ---------------------------------------------------------------- a message

  private async read(before: Conversation, message: string, display: Display): Promise<Turn> {
    const { language } = display;
    const understood = await this.understand(before, message);
    if (!understood) {
      return { answer: textAnswer('UNAVAILABLE', fixedText('unavailable', language)), next: null };
    }
    const output = withSaidCurrency(understood, message);
    if (output.intent === 'CHAT')
      return this.chat(before.chat, message, output.reply ?? '', language);
    const names = (['place', 'project', 'developer'] as const).flatMap((field): AskedName[] => {
      const text = output.set[`${field}_text`]?.trim();
      return text ? [{ field, text: field === 'place' ? placeName(text) : text }] : [];
    });
    const asked = { intent: output.intent, topic: output.topic };
    return this.resolve(mergeSearch(before.search, output), names, asked, display);
  }

  /** The model's reading of the message, or null when no model gives a valid one (FR-AIA-07). */
  private async understand(
    { search, chat }: Conversation,
    message: string,
  ): Promise<AssistantModelOutput | null> {
    if (!this.models) return null;
    const types = (await this.reference.listActive('property-types')).flatMap(
      ({ code, nameAr, nameEn }) => (code === null ? [] : [{ code, nameAr, nameEn }]),
    );
    const { schema, read } = modelOutput(types.map(({ code }) => code));
    const { value, attempts } = await askModels(
      this.models,
      {
        instructions: systemPrompt(types, promptToday(marketToday())),
        input: promptInput(maskContacts(message), searchByName(search), chat),
        schema,
      },
      read,
    );
    if (value === null) {
      // NFR-18: how it failed, never what was asked or answered.
      this.logger.warn({
        msg: 'The language model gave no valid answer',
        attempts: attempts.map(({ model, outcome, milliseconds, error }) => ({
          model,
          outcome,
          milliseconds,
          status: error?.status ?? null,
          code: error?.code ?? null,
        })),
      });
    }
    return value;
  }

  // ---------------------------------------------------------------- general chat (BR-17)

  /** The model's own words, when nothing in them could be taken for REIH data. The search stays as it was. */
  private async chat(
    chat: readonly ChatExchange[],
    message: string,
    words: string,
    language: Locale,
  ): Promise<Turn> {
    const reply = checkedReply(words);
    if (reply === null || (await this.readModel.namesProject(reply))) {
      return { answer: textAnswer('CHAT', fixedText('chatReplaced', language)), next: null };
    }
    const exchange = { broker: maskContacts(message), assistant: reply };
    return {
      answer: textAnswer(
        'CHAT',
        { displayText: reply, speechText: firstSentences(reply) },
        { general: true },
      ),
      next: { chat: [...chat, exchange].slice(-CHAT_MEMORY) },
    };
  }

  // ---------------------------------------------------------------- a choice (FR-AIA-05)

  private async choose(before: Conversation, choiceId: string, display: Display): Promise<Turn> {
    const { search, pending } = before;
    if (pending?.about === 'price_unit') {
      const unit = UNITS_OF_POUNDS.find((value) => value === choiceId);
      if (unit && search.price) {
        return this.search({ ...search, price: { ...search.price, unit } }, display);
      }
    }
    if (pending?.about === 'name') {
      const chosen = pending.options.find(({ id }) => id === choiceId);
      if (chosen) {
        const named = { ...search, [pending.field]: chosen };
        return this.resolve(named, pending.later, pending.asked, display);
      }
    }
    return {
      answer: textAnswer('CLARIFY', fixedText('choiceExpired', display.language)),
      next: null,
    };
  }

  // ---------------------------------------------------------------- names, then the answer

  /** Finds each name in the database, asks when several fit, and then answers. */
  private async resolve(
    search: Search,
    [name, ...later]: readonly AskedName[],
    asked: Asked,
    display: Display,
  ): Promise<Turn> {
    const { language } = display;
    if (!name) {
      if (asked.intent === 'SEARCH_UNITS') return this.search(search, display);
      const answer = search.project
        ? await this.projects.answer(search.project.id, asked.topic, display)
        : textAnswer('CLARIFY', fixedText('whichProject', language));
      return { answer, next: { search, pending: null } };
    }

    const { field, text } = name;
    const match = matchName(await this.readModel.nameCandidates(field, text, CANDIDATES));
    if (match.outcome === 'none') {
      return { answer: textAnswer('NO_RESULTS', unknownText(field, language)), next: null };
    }
    if (match.outcome === 'found') {
      return this.resolve({ ...search, [field]: refOf(match.value) }, later, asked, display);
    }
    const options = match.options.map(refOf);
    return {
      answer: textAnswer('CLARIFY', whichText(field, language), {
        options: options.map((option) => ({ id: option.id, name: pickName(option, language) })),
      }),
      next: { search, pending: { about: 'name', field, options, later, asked } },
    };
  }

  private async search(search: Search, display: Display): Promise<Turn> {
    const { language } = display;
    const { price } = search;
    let sypPerUnit: string | null = null;
    if (price && price.currency !== 'SYP') {
      const rate = price.currency === 'OTHER' ? null : await this.rates.latest(price.currency);
      if (!rate) {
        const text = currencyText(await this.units.currencies(), language);
        return { answer: textAnswer('CLARIFY', text), next: null };
      }
      ({ sypPerUnit } = rate);
    }
    if (
      price?.unit === 'UNSPECIFIED' &&
      mayBeOldPounds(price, await this.readModel.highestAvailablePrice())
    ) {
      const copy = messages[language].assistant;
      const names = { OLD_POUND: copy.oldPoundsYes, NEW_POUND: copy.oldPoundsNo };
      return {
        answer: textAnswer('CLARIFY', fixedText('askOldPounds', language), {
          options: UNITS_OF_POUNDS.map((id) => ({ id, name: names[id] })),
        }),
        next: { search, pending: { about: 'price_unit' } },
      };
    }
    return {
      answer: await this.units.answer(search, toSypRange(price, sypPerUnit), display),
      next: { search, pending: null },
    };
  }
}

function refOf({ id, nameAr, nameEn, place }: NameCandidate): NamedRef | PlaceRef {
  return place ? { id, nameAr, nameEn, ...place } : { id, nameAr, nameEn };
}
