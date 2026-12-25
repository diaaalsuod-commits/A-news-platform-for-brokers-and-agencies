import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import type { AssistantModelOutput } from '@reih/contracts';
import { Redis } from 'ioredis';
import type { NameField } from '../../policies/assistant/answer-text.policy.js';
import {
  EMPTY_SEARCH,
  type NamedRef,
  type PlaceRef,
  type Search,
} from '../../policies/assistant/conversation.policy.js';
import {
  ASSISTANT_LIMITS,
  CONVERSATION_SECONDS,
  userDay,
} from '../../policies/assistant/limits.policy.js';
import { AppError } from '../../support/http/index.js';
import { REDIS } from '../../support/queue/index.js';

/** A name of the message that still has to be found. */
export interface AskedName {
  field: NameField;
  text: string;
}

/** What a message asks for, beside its filters; `notes` say how it was read (FR-AIA-01). */
export type Asked = Pick<AssistantModelOutput, 'intent' | 'topic'> & { notes: string[] };

/** A question of the assistant that waits for the broker's choice (FR-AIA-05). */
export type Pending =
  | {
      about: 'name';
      field: NameField;
      options: (NamedRef | PlaceRef)[];
      /** The names of the same message that come after this one. */
      later: AskedName[];
      asked: Asked;
    }
  | { about: 'price_unit'; asked: Asked };

/** One turn of general chat, for "tell me more": masked, and never an answer from the database (NFR-18). */
export interface ChatExchange {
  broker: string;
  assistant: string;
}

export interface Conversation {
  search: Search;
  pending: Pending | null;
  /** What a general question was about, so that "and in Daraa?" goes on with it; null after a search. */
  topic: AssistantModelOutput['topic'];
  /** The last ones, the oldest first. */
  chat: ChatExchange[];
}

const EMPTY_CONVERSATION: Conversation = {
  search: EMPTY_SEARCH,
  pending: null,
  topic: null,
  chat: [],
};

/** The shape below; another number makes a state of an older release unreadable, so it is dropped. */
const VERSION = 2;
const TWO_DAYS = 48 * 60 * 60;

/**
 * FR-AIA-02, NFR-18: the state of a conversation, in Redis for 30 minutes: filters, and the last masked
 * exchanges of general chat. The user is part of the key, so nobody reads or continues another user's conversation.
 */
@Injectable()
export class ConversationStore {
  private readonly logger = new Logger(ConversationStore.name);

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  /** FR-AIA-07: counts one message in the calendar day of Syria (NFR-06), or refuses it. */
  async countMessage(userId: string, now: Date): Promise<void> {
    const key = `assistant:messages:${userId}:${userDay(now)}`;
    const count = await this.reach(async () => {
      const results = await this.redis.multi().incr(key).expire(key, TWO_DAYS).exec();
      return results?.[0]?.[1] as number;
    });
    if (count > ASSISTANT_LIMITS.perDay) {
      throw new AppError('TOO_MANY_REQUESTS', HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  /** The conversation, or an empty one when it is new, another user's, or older than 30 minutes. */
  async load(userId: string, conversationId: string): Promise<Conversation> {
    const text = await this.reach(() => this.redis.get(keyOf(userId, conversationId)));
    const saved = text ? (JSON.parse(text) as Conversation & { v: number }) : null;
    if (saved?.v !== VERSION) return EMPTY_CONVERSATION;
    const { v: _version, ...conversation } = saved;
    return conversation;
  }

  async save(userId: string, conversationId: string, conversation: Conversation): Promise<void> {
    const text = JSON.stringify({ v: VERSION, ...conversation });
    await this.reach(() =>
      this.redis.set(keyOf(userId, conversationId), text, 'EX', CONVERSATION_SECONDS),
    );
  }

  /** Redis down is 503, as for every limited route that must not run uncounted. */
  private async reach<T>(command: () => Promise<T>): Promise<T> {
    try {
      return await command();
    } catch (error) {
      // The name only: a Redis error can quote its command, and the command holds the state.
      const name = error instanceof Error ? error.name : 'unknown';
      this.logger.warn(`The assistant could not reach Redis: ${name}`);
      throw new AppError('SERVICE_UNAVAILABLE', HttpStatus.SERVICE_UNAVAILABLE);
    }
  }
}

const keyOf = (userId: string, conversationId: string) =>
  `assistant:conversation:${userId}:${conversationId}`;
