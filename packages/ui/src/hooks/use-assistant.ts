'use client';

import { type AssistantResponse, assistantResponseSchema } from '@reih/contracts';
import { useEffect, useRef, useState } from 'react';
import { useApi } from '../api/hooks';
import type { AssistantTurn } from '../view-models/assistant-model';
import type { DisplayPrefs } from '../view-models/explore-model';

/** What was sent: a message, or the option chosen for the assistant's last question (FR-AIA-05). */
interface Sent {
  question: string;
  choiceId?: string;
}

/** Why there is no answer: the assistant's own text when no language model answered, or an error. */
export type AssistantFailure = Sent & ({ text: string } | { error: unknown });

interface Conversation {
  id: string | null;
  turns: AssistantTurn[];
}
const NOTHING: Conversation = { id: null, turns: [] };

/**
 * The conversation of the user who is logged in, while this page of the browser lives: it is still there
 * after a change of language or a visit to another screen (SRS 3.1). In memory only: a question may name a
 * client, so it is never written to the browser's storage (NFR-18).
 */
let kept: {
  userId: string;
  open: boolean;
  conversation: Conversation;
  draft: string;
  readAloud: boolean;
} | null = null;

/** UC-02.10: the conversation with the assistant, and whether its panel is open. */
export function useAssistant(userId: string, prefs: DisplayPrefs) {
  const api = useApi();
  const [initial] = useState(() => (kept?.userId === userId ? kept : null));
  const [open, setOpen] = useState(initial?.open ?? false);
  const [conversation, setConversation] = useState(initial?.conversation ?? NOTHING);
  const [draft, setDraft] = useState(initial?.draft ?? '');
  /** FR-AIA-06: off until the broker turns it on. */
  const [readAloud, setReadAloud] = useState(initial?.readAloud ?? false);
  const [pending, setPending] = useState<Sent | null>(null);
  const [failure, setFailure] = useState<AssistantFailure | null>(null);
  const running = useRef<AbortController | null>(null);

  useEffect(() => {
    kept = { userId, open, conversation, draft, readAloud };
  }, [userId, open, conversation, draft, readAloud]);
  useEffect(() => () => running.current?.abort(), []);

  const send = async (sent: Sent): Promise<AssistantResponse | null> => {
    // One question at a time, also after a double click.
    if (running.current) return null;
    const controller = new AbortController();
    running.current = controller;
    setPending(sent);
    setFailure(null);
    try {
      const answer = await api.post('/assistant/messages', {
        body: {
          ...(conversation.id && { conversationId: conversation.id }),
          ...(sent.choiceId ? { choiceId: sent.choiceId } : { message: sent.question }),
          currency: prefs.currency,
        },
        schema: assistantResponseSchema,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return null;
      const unavailable = answer.kind === 'UNAVAILABLE';
      setConversation(({ turns }) => ({
        id: answer.conversationId,
        turns: unavailable
          ? turns
          : [...turns, { id: (turns.at(-1)?.id ?? 0) + 1, question: sent.question, answer }],
      }));
      // FR-AIA-07: the question stays in the input until it has an answer.
      if (unavailable) setFailure({ ...sent, text: answer.displayText });
      else if (!sent.choiceId) setDraft('');
      return unavailable ? null : answer;
    } catch (error) {
      if (!controller.signal.aborted) setFailure({ ...sent, error });
      return null;
    } finally {
      if (running.current === controller) {
        running.current = null;
        setPending(null);
      }
    }
  };

  return {
    open,
    setOpen,
    turns: conversation.turns,
    draft,
    setDraft,
    readAloud,
    setReadAloud,
    pending,
    failure,
    ask: (message: string) => {
      const question = message.trim();
      if (!question) return;
      setDraft(message);
      void send({ question });
    },
    choose: (option: { id: string; name: string }) =>
      void send({ question: option.name, choiceId: option.id }),
    retry: () => {
      // The question may have been corrected in the input since.
      if (failure?.choiceId) void send({ question: failure.question, choiceId: failure.choiceId });
      else if (draft.trim()) void send({ question: draft.trim() });
    },
    /** A new conversation: nothing of the old one is left on the screen, and the next message starts anew. */
    reset: () => {
      running.current?.abort();
      running.current = null;
      setPending(null);
      setFailure(null);
      setConversation(NOTHING);
      setDraft('');
    },
  };
}
export type Assistant = ReturnType<typeof useAssistant>;
