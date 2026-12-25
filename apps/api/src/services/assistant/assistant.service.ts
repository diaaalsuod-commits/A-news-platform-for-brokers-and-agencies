import { randomUUID } from 'node:crypto';
import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import {
  type AssistantDataTopic,
  assistantDataTopicValues,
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
  type NameField,
  smallTalkText,
  unavailableText,
  unknownText,
  whichText,
} from '../../policies/assistant/answer-text.policy.js';
import {
  isEmptySearch,
  mergeSearch,
  type NamedRef,
  type PlaceRef,
  type Search,
  searchByName,
} from '../../policies/assistant/conversation.policy.js';
import { withSaidCurrency } from '../../policies/assistant/currency-words.policy.js';
import { basicReading } from '../../policies/assistant/basic-reader.policy.js';
import { checkedReply, firstSentences } from '../../policies/assistant/chat-reply.policy.js';
import { CHAT_MEMORY, nextProviderDay } from '../../policies/assistant/limits.policy.js';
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
import { fill } from '../../policies/assistant/text-format.policy.js';
import {
  acceptedWishes,
  vagueNotes,
  wishNotes,
} from '../../policies/assistant/understood.policy.js';
import { languageOf, smallTalk } from '../../policies/assistant/small-talk.policy.js';
import { AppError, type RequestUser } from '../../support/http/index.js';
import {
  askModels,
  LLM_MODELS,
  type LlmAnswer,
  type LlmAttempt,
  type LlmModels,
} from '../../support/llm/index.js';
import { pickName } from '../../support/localization/index.js';
import { type Answer, textAnswer } from './answer.js';
import {
  type Asked,
  type AskedName,
  type ChatExchange,
  type Conversation,
  ConversationStore,
} from './conversation.store.js';
import { DataAnswerService } from './data-answer.service.js';
import { ProjectAnswerService } from './project-answer.service.js';
import { type Display, UnitAnswerService } from './unit-answer.service.js';

/** More than are ever offered, so that a close second is always seen. */
const CANDIDATES = 5;
/** FR-AIA-01 */
const PLACES_MAX = 3;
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
    private readonly data: DataAnswerService,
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
    const { value: understood, attempts } = await this.understand(before, message);
    if (!understood) return this.withoutModel(before, message, attempts, display);
    const output = withSaidCurrency(understood, message);
    if (output.intent === 'CHAT')
      return this.chat(before.chat, message, output.reply ?? '', language);
    return this.answer(before, output, message, display);
  }

  /** The filters of a message, and what it wants to know about them, become an answer. */
  private async answer(
    before: Conversation,
    output: AssistantModelOutput,
    message: string,
    display: Display,
  ): Promise<Turn> {
    const { language } = display;
    const copy = messages[language].assistant.understood;
    const { places, notes: placeNotes } = await this.knownPlaces(output.set.places ?? []);
    const wishes = acceptedWishes(message, output.not_stored);
    const notes = [
      ...vagueNotes(message, output, language),
      ...placeNotes.map((note) => fill(copy[note])),
      ...wishNotes(wishes, language),
    ];

    const names: AskedName[] = [
      ...places.map((text) => ({ field: 'place' as const, text })),
      ...(['project', 'developer'] as const).flatMap((field): AskedName[] => {
        const text = output.set[`${field}_text`]?.trim();
        return text ? [{ field, text }] : [];
      }),
    ];
    const merged = mergeSearch(before.search, output);
    // The places of a message are the whole list: "in Daraa then" leaves no Damascus behind.
    const search = places.length > 0 ? { ...merged, places: [] } : merged;
    if (
      output.intent === 'SEARCH_UNITS' &&
      wishes.length > 0 &&
      names.length === 0 &&
      isEmptySearch(search)
    ) {
      const text = fixedText('whichFilter', language);
      return { answer: textAnswer('CLARIFY', text, { notes }), next: { search, pending: null } };
    }
    const asked: Asked = { intent: output.intent, topic: output.topic, notes };
    return this.resolve(search, names, asked, display);
  }

  /**
   * FR-AIA-01: at most three places. One of several that no name comes near is left out and said so; a
   * single one goes on to its own answer.
   */
  private async knownPlaces(
    said: readonly string[],
  ): Promise<{ places: string[]; notes: ('unknownPlace' | 'tooManyPlaces')[] }> {
    const all = [
      ...new Set(said.map((text) => placeName(text.trim())).filter((text) => text !== '')),
    ];
    const first = all.slice(0, PLACES_MAX);
    const tooMany = all.length > PLACES_MAX ? (['tooManyPlaces'] as const) : [];
    if (first.length < 2) return { places: first, notes: [...tooMany] };
    const known: string[] = [];
    for (const text of first) {
      const candidates = await this.readModel.nameCandidates('place', text, CANDIDATES);
      if (matchName(candidates).outcome !== 'none') known.push(text);
    }
    if (known.length === 0) return { places: first.slice(0, 1), notes: [...tooMany] };
    const unknown = known.length < first.length ? (['unknownPlace'] as const) : [];
    return { places: known, notes: [...tooMany, ...unknown] };
  }

  /** The model's reading of the message; its value is null when no model gives a valid one (FR-AIA-07). */
  private async understand(
    { search, topic, chat }: Conversation,
    message: string,
  ): Promise<LlmAnswer<AssistantModelOutput>> {
    if (!this.models) return { value: null, attempts: [] };
    const types = (await this.reference.listActive('property-types')).flatMap(
      ({ code, nameAr, nameEn }) => (code === null ? [] : [{ code, nameAr, nameEn }]),
    );
    const { schema, read } = modelOutput(types.map(({ code }) => code));
    const { value, attempts } = await askModels(
      this.models,
      {
        instructions: systemPrompt(types, promptToday(marketToday())),
        input: promptInput(maskContacts(message), searchByName(search, topic), chat),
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
    return { value, attempts };
  }

  // ---------------------------------------------------------------- no model answers (FR-AIA-07)

  /**
   * Small talk has fixed words, a plain search the basic reader. Anything else is not guessed at: the broker
   * hears why nobody answers, and when that ends.
   */
  private async withoutModel(
    before: Conversation,
    message: string,
    attempts: readonly LlmAttempt[],
    display: Display,
  ): Promise<Turn> {
    const { language } = display;
    const talk = smallTalk(message);
    if (talk) {
      return {
        answer: textAnswer('CHAT', smallTalkText(talk, languageOf(message))),
        next: null,
      };
    }
    const [governorates, types] = await Promise.all([
      this.readModel.listFilterAreas(),
      this.reference.listActive('property-types'),
    ]);
    const places = governorates.flatMap((governorate) => [governorate, ...governorate.districts]);
    const names = {
      places: places.flatMap(({ nameAr, nameEn }) => [nameAr, nameEn]),
      types: types.flatMap(({ code }) => (code === null ? [] : [code])),
    };
    const plain = basicReading(message, names, !isEmptySearch(before.search));
    if (plain) {
      const { answer, next } = await this.answer(before, plain, message, display);
      const note = messages[language].assistant.understood.basic;
      return { answer: { ...answer, notes: [...answer.notes, note] }, next };
    }
    const quota =
      attempts.length > 0 &&
      attempts.every(({ outcome, error }) => outcome === 'quota' || error?.code === 'daily_limit');
    const text = unavailableText(quota ? nextProviderDay(new Date()) : null, language);
    return { answer: textAnswer('UNAVAILABLE', text), next: null };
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
        const said = { ...search, price: { ...search.price, unit } };
        return this.find(said, pending.asked, display);
      }
    }
    if (pending?.about === 'name') {
      const chosen = pending.options.find(({ id }) => id === choiceId);
      if (chosen) {
        return this.resolve(
          withName(search, pending.field, chosen),
          pending.later,
          pending.asked,
          display,
        );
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
      if (asked.intent !== 'PROJECT_INFO') return this.find(search, asked, display);
      const answer = search.project
        ? await this.projects.answer(search.project.id, asked.topic, display)
        : textAnswer('CLARIFY', fixedText('whichProject', language));
      return {
        answer: { ...answer, notes: asked.notes },
        next: { search, pending: null, topic: null },
      };
    }

    const { field, text } = name;
    const match = matchName(await this.readModel.nameCandidates(field, text, CANDIDATES));
    if (match.outcome === 'none') {
      return { answer: textAnswer('NO_RESULTS', unknownText(field, language)), next: null };
    }
    if (match.outcome === 'found') {
      return this.resolve(withName(search, field, refOf(match.value)), later, asked, display);
    }
    const options = match.options.map(refOf);
    return {
      answer: textAnswer('CLARIFY', whichText(field, language), {
        options: options.map((option) => ({ id: option.id, name: pickName(option, language) })),
      }),
      next: { search, pending: { about: 'name', field, options, later, asked } },
    };
  }

  /** The units of a search, or the figures of a general question (FR-AIA-04), once its price is in SYP. */
  private async find(search: Search, asked: Asked, display: Display): Promise<Turn> {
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
        next: { search, pending: { about: 'price_unit', asked } },
      };
    }
    const range = toSypRange(price, sypPerUnit);
    const topic = asked.intent === 'DATA_INFO' ? dataTopic(asked.topic) : null;
    const answer = topic
      ? await this.data.answer(search, range, topic, display)
      : await this.units.answer(search, range, display);
    return {
      answer: { ...answer, notes: [...asked.notes, ...answer.notes] },
      next: { search, pending: null, topic },
    };
  }
}

/** A general question always has a topic of its own; a topic of one project is answered with the overview. */
function dataTopic(topic: AssistantModelOutput['topic']): AssistantDataTopic {
  if (topic === 'PRICES') return 'PRICE_RANGE';
  return assistantDataTopicValues.find((value) => value === topic) ?? 'OVERVIEW';
}

/** The search with a name that was found; a place joins the others, once. */
function withName(search: Search, field: NameField, ref: NamedRef | PlaceRef): Search {
  if (field !== 'place') return { ...search, [field]: ref };
  const others = search.places.filter(({ id }) => id !== ref.id);
  return { ...search, places: [...others, ref as PlaceRef] };
}

function refOf({ id, nameAr, nameEn, place }: NameCandidate): NamedRef | PlaceRef {
  return place ? { id, nameAr, nameEn, ...place } : { id, nameAr, nameEn };
}
