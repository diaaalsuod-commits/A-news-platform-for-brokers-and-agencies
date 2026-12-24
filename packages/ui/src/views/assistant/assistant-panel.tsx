'use client';

import { ASSISTANT_MESSAGE_MAX } from '@reih/contracts';
import { useTranslations } from 'next-intl';
import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { useErrorText } from '../../api/hooks';
import { richTags } from '../../components/text';
import type { Assistant, AssistantFailure } from '../../hooks/use-assistant';
import { useIsPhone } from '../../hooks/use-is-phone';
import { useDictation, useReadAloud } from '../../hooks/use-speech';
import { limitOf } from '../../view-models/assistant-model';
import type { DisplayPrefs } from '../../view-models/explore-model';
import { AssistantAnswer, type AssistantLinks } from './assistant-answer';

const EXAMPLES = ['price', 'cheapest', 'ready'] as const;
/** After this the waiting line says that the search still runs. */
const STILL_WAITING_MS = 3_000;
/** The space above a question that has been scrolled to, as styles.css has it. */
const LOG_PADDING = 14;
/** The counter of the characters appears when there are few left. */
const FEW_LEFT = 30;

export interface AssistantPanelProps {
  assistant: Assistant;
  prefs: DisplayPrefs;
  links: AssistantLinks;
  onFilters: () => void;
  onClose: () => void;
}

/**
 * UC-02.10: the conversation with the assistant (docs/plans/phase-9.md, "Sketch of the panel"). Beside the
 * map on a large screen; on a phone over the whole page, as the project card is (NFR-07).
 */
export function AssistantPanel({
  takeFocus,
  ...props
}: AssistantPanelProps & {
  /** False for a panel that comes back with the page, after a change of language. */
  takeFocus: boolean;
}) {
  const titleId = useId();
  const phone = useIsPhone();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!phone || !element) return;
    element.showModal();
    // Not the input: the keyboard of the phone would cover the examples and the last answer.
    element.querySelector('h2')?.focus();
    return () => element.close();
  }, [phone]);

  if (phone) {
    return (
      <dialog
        ref={dialog}
        className="reih-assistant-full"
        aria-labelledby={titleId}
        onCancel={(event) => {
          event.preventDefault();
          props.onClose();
        }}
      >
        <PanelBody {...props} titleId={titleId} phone takeFocus={false} />
      </dialog>
    );
  }
  return (
    <aside
      className="reih-assistant"
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        props.onClose();
      }}
    >
      <PanelBody {...props} titleId={titleId} phone={false} takeFocus={takeFocus} />
    </aside>
  );
}

function PanelBody({
  assistant,
  prefs,
  links,
  onFilters,
  onClose,
  titleId,
  phone,
  takeFocus,
}: AssistantPanelProps & { titleId: string; phone: boolean; takeFocus: boolean }) {
  const t = useTranslations('assistantPanel');
  const { turns, pending, failure, draft, readAloud } = assistant;
  const id = useId();
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const lastText = useRef<HTMLParagraphElement>(null);
  const waiting = useWaiting(pending !== null);
  const last = turns.at(-1);
  const dictation = useDictation(assistant.setDraft);
  const voice = useReadAloud();
  const { listening } = dictation;
  const { read, stop: hush } = voice;

  useEffect(() => {
    if (takeFocus) input.current?.focus();
  }, [takeFocus]);

  // An answer is read from its question on; waiting and a failure stand at the end, after the last answer.
  useEffect(() => {
    const element = log.current;
    if (!element) return;
    const turn = element.querySelector<HTMLElement>('li[data-last]');
    element.scrollTop =
      pending || failure ? element.scrollHeight : (turn?.offsetTop ?? 0) - LOG_PADDING;
  }, [last?.id, pending, failure]);

  // The button that asked (an example, an option, Retry) is gone: the answer takes the focus. A broker who
  // typed stays in the input, except on a phone, where the keyboard would cover the answer.
  const shownId = useRef(last?.id);
  useEffect(() => {
    if (shownId.current === last?.id) return;
    shownId.current = last?.id;
    if (last === undefined) return;
    if (phone || document.activeElement !== input.current) {
      lastText.current?.focus({ preventScroll: true });
    }
    if (readAloud) read(last.answer.speechText);
  }, [last, phone, readAloud, read]);

  // FR-AIA-06: the voice stops at a new question, and does not speak into the microphone.
  const busy = pending !== null || listening;
  useEffect(() => {
    if (busy) hush();
  }, [busy, hush]);

  // What was heard is in the input, where it can be corrected before it is sent.
  const wasListening = useRef(false);
  useEffect(() => {
    if (wasListening.current && !listening && !phone && !pending) input.current?.focus();
    wasListening.current = listening;
  }, [listening, phone, pending]);

  const send = () => {
    if (!draft.trim()) return;
    dictation.cancel();
    assistant.ask(draft);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    // Enter also ends a word that an input method is composing.
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    send();
  };
  const left = ASSISTANT_MESSAGE_MAX - draft.length;

  return (
    <>
      <header className="reih-assistant-head">
        <h2 id={titleId} tabIndex={-1}>
          {t('title')}
        </h2>
        {voice.supported && (
          <button
            type="button"
            className="reih-assistant-voice"
            aria-pressed={readAloud}
            aria-label={t('voice.readAloudLabel')}
            onClick={() => {
              if (readAloud) hush();
              else voice.allow();
              assistant.setReadAloud(!readAloud);
            }}
          >
            <Icon path="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />
            {t('voice.readAloud')}
          </button>
        )}
        {(turns.length > 0 || failure) && (
          <button
            type="button"
            className="reih-link-button"
            onClick={() => {
              dictation.cancel();
              hush();
              assistant.reset();
              input.current?.focus();
            }}
          >
            {t('newConversation')}
          </button>
        )}
        <button
          type="button"
          className="reih-panel-close"
          aria-label={t('close')}
          onClick={onClose}
        >
          <span aria-hidden="true">✕</span>
        </button>
      </header>
      <p id={`${id}-notice`} className="reih-assistant-notice">
        {t('notice')}
        {dictation.supported && ` ${t('voice.notice')}`}
      </p>
      {readAloud && !voice.hasVoice && (
        <p role="status" className="reih-assistant-notice">
          {t('voice.noVoice')}
        </p>
      )}
      {/* The short text only: a list of cards with their buttons is too long to be read out. */}
      <p className="reih-visually-hidden" aria-live="polite">
        {waiting ? t(waiting) : last?.answer.displayText}
      </p>
      <div
        ref={log}
        className="reih-assistant-log"
        role="group"
        aria-label={t('conversation')}
        tabIndex={0}
      >
        {turns.length === 0 && !pending && !failure && (
          <div className="reih-assistant-start">
            <p>{t('start')}</p>
            {EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => {
                  dictation.cancel();
                  assistant.ask(t.markup(`examples.${example}`, { ltr: (chunks) => chunks }));
                }}
              >
                <span>{t.rich(`examples.${example}`, richTags)}</span>
              </button>
            ))}
          </div>
        )}
        {turns.length > 0 && (
          <ol>
            {turns.map((turn) => {
              const isLast = turn === last;
              return (
                <li key={turn.id} data-last={isLast || undefined}>
                  <p className="reih-assistant-question">
                    <span className="reih-visually-hidden">{t('you')} </span>
                    <bdi>{turn.question}</bdi>
                  </p>
                  <AssistantAnswer
                    answer={turn.answer}
                    prefs={prefs}
                    links={links}
                    textRef={isLast ? lastText : null}
                    onOption={isLast && !pending ? assistant.choose : null}
                  />
                </li>
              );
            })}
          </ol>
        )}
        {waiting && (
          // Read out by the live region above.
          <p className="reih-assistant-waiting" aria-hidden="true">
            <span className="reih-spinner" />
            {t(waiting)}
          </p>
        )}
        {failure && <Failure failure={failure} onRetry={assistant.retry} onFilters={onFilters} />}
      </div>
      <form
        method="post"
        className="reih-assistant-form"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        <div className="reih-field">
          <label htmlFor={`${id}-input`} className="reih-visually-hidden">
            {t('inputLabel')}
          </label>
          <textarea
            ref={input}
            id={`${id}-input`}
            // Empty, it follows the page: "auto" would write the Arabic placeholder left to right.
            dir={draft ? 'auto' : undefined}
            rows={1}
            maxLength={ASSISTANT_MESSAGE_MAX}
            placeholder={t('placeholder')}
            aria-describedby={`${id}-notice`}
            value={draft}
            readOnly={busy}
            onChange={(event) => assistant.setDraft(event.target.value)}
            onKeyDown={onKeyDown}
          />
        </div>
        {dictation.supported && (
          <button
            type="button"
            className="reih-assistant-mic"
            data-listening={listening || undefined}
            aria-label={listening ? t('voice.stop') : t('voice.start')}
            aria-disabled={pending !== null}
            onClick={() => {
              if (listening) dictation.stop();
              else if (!pending) dictation.start(draft);
            }}
          >
            {listening ? (
              <Icon path="M7 7h10v10H7z" />
            ) : (
              <Icon path="M12 4a3 3 0 0 0-3 3v4a3 3 0 0 0 6 0V7a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4" />
            )}
          </button>
        )}
        <button
          type="submit"
          className="reih-primary"
          aria-disabled={pending !== null || !draft.trim()}
        >
          {t('send')}
        </button>
        {listening ? (
          <p role="status" className="reih-assistant-hint reih-assistant-listening">
            {t('voice.listening')}
          </p>
        ) : (
          dictation.problem && (
            <p role="alert" className="reih-assistant-hint reih-inline-error">
              {t(`voice.problem.${dictation.problem}`)}
            </p>
          )
        )}
        {left <= FEW_LEFT && (
          <p className="reih-assistant-hint reih-small reih-muted">
            {t.rich('left', { left, ...richTags })}
          </p>
        )}
      </form>
    </>
  );
}

function Icon({ path }: { path: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** What the waiting line says: at once that the search has begun, and after a while that it still runs. */
function useWaiting(pending: boolean): 'waiting' | 'stillWaiting' | null {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setLate(true), STILL_WAITING_MS);
    return () => {
      clearTimeout(timer);
      setLate(false);
    };
  }, [pending]);
  if (!pending) return null;
  return late ? 'stillWaiting' : 'waiting';
}

/** FR-AIA-07: no answer. The question is still in the input, and the filters always work. */
function Failure({
  failure,
  onRetry,
  onFilters,
}: {
  failure: AssistantFailure;
  onRetry: () => void;
  onFilters: () => void;
}) {
  const t = useTranslations('assistantPanel');
  const errorText = useErrorText();
  const limit = 'error' in failure ? limitOf(failure.error) : null;
  return (
    <div role="alert" className="reih-alert" data-tone="error">
      <p>
        {'text' in failure
          ? failure.text
          : limit === 'day'
            ? t('dayLimit')
            : limit
              ? t.rich('hourLimit', { minutes: limit.minutes, ...richTags })
              : errorText(failure.error)}
      </p>
      <div className="reih-assistant-actions">
        <button type="button" onClick={onRetry}>
          {t('retry')}
        </button>
        <button type="button" onClick={onFilters}>
          {t('useFilters')}
        </button>
      </div>
    </div>
  );
}
