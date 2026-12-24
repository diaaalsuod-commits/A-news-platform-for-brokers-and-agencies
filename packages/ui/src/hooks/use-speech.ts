'use client';

import { useLocale } from 'next-intl';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  dictated,
  hasVoiceFor,
  SPEECH_LANGUAGE,
  speechProblem,
  type SpeechProblem,
} from '../view-models/speech-model';

/** The part of the Web Speech API used here; TypeScript's DOM library does not have it. */
interface Recognition extends EventTarget {
  lang: string;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
interface RecognitionEvents {
  result: { results: ArrayLike<ArrayLike<{ transcript: string }>> };
  error: { error: string };
}
type RecognitionClass = new () => Recognition;

function recognitionClass(): RecognitionClass | undefined {
  const { SpeechRecognition, webkitSpeechRecognition } = window as unknown as Record<
    string,
    RecognitionClass | undefined
  >;
  return SpeechRecognition ?? webkitSpeechRecognition;
}

const never = () => () => undefined;

/**
 * FR-AIA-06: a question that is spoken. The browser's own service turns it into text (SRS 2.4), which goes to
 * `onText` while it is spoken; nothing is sent. Not supported in Firefox: there is no microphone button then.
 */
export function useDictation(onText: (text: string) => void) {
  const locale = useLocale();
  const supported = useSyncExternalStore(
    never,
    () => recognitionClass() !== undefined,
    () => false,
  );
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState<SpeechProblem | null>(null);
  const running = useRef<Recognition | null>(null);
  const latest = useRef(onText);
  latest.current = onText;

  /** Ends without a result, for a question that is sent or a panel that closes. */
  const cancel = useCallback(() => {
    const recognition = running.current;
    running.current = null;
    recognition?.abort();
    setListening(false);
  }, []);
  useEffect(() => cancel, [cancel]);

  const start = (before: string) => {
    const Recognition = recognitionClass();
    if (!Recognition || running.current) return;
    const recognition = new Recognition();
    running.current = recognition;
    recognition.lang = SPEECH_LANGUAGE[locale] ?? locale;
    recognition.interimResults = true;
    let heard = false;
    let failed = false;
    const on = <K extends keyof RecognitionEvents>(
      name: K,
      handler: (event: RecognitionEvents[K]) => void,
    ) =>
      recognition.addEventListener(name, (event) => {
        // An event of a recognition that was cancelled counts no more.
        if (running.current === recognition) handler(event as unknown as RecognitionEvents[K]);
      });
    on('result', ({ results }) => {
      const spoken = Array.from(results, (result) => result[0]?.transcript ?? '').join(' ');
      heard ||= spoken.trim() !== '';
      latest.current(dictated(before, spoken));
    });
    on('error', ({ error }) => {
      failed = true;
      setProblem(speechProblem(error));
    });
    recognition.addEventListener('end', () => {
      if (running.current !== recognition) return;
      running.current = null;
      setListening(false);
      // Some browsers end in silence without the "no-speech" error.
      if (!heard && !failed) setProblem('noSpeech');
    });
    setProblem(null);
    setListening(true);
    try {
      recognition.start();
    } catch {
      running.current = null;
      setListening(false);
      setProblem('failed');
    }
  };

  return {
    supported,
    listening,
    problem,
    start,
    /** The broker has finished: what was heard so far still arrives. */
    stop: () => running.current?.stop(),
    cancel,
  };
}

const synthesis = () => (typeof window === 'undefined' ? undefined : window.speechSynthesis);

/** FR-AIA-06: the short summary of an answer, read aloud by a voice of the device in the screen's language. */
export function useReadAloud() {
  const locale = useLocale();
  const supported = useSyncExternalStore(
    never,
    () => synthesis() !== undefined,
    () => false,
  );
  // The list of voices is empty at first in most browsers.
  const hasVoice = useSyncExternalStore(
    (onChange) => {
      synthesis()?.addEventListener('voiceschanged', onChange);
      return () => synthesis()?.removeEventListener('voiceschanged', onChange);
    },
    () => hasVoiceFor(synthesis()?.getVoices() ?? [], locale),
    () => false,
  );

  const stop = useCallback(() => synthesis()?.cancel(), []);
  /** Safari lets a page speak later only when it has spoken during a tap: this says nothing, in the tap. */
  const allow = () => synthesis()?.speak(new SpeechSynthesisUtterance(''));
  useEffect(() => stop, [stop]);
  const read = useCallback(
    (text: string) => {
      const speech = synthesis();
      const voice = speech?.getVoices().find((item) => hasVoiceFor([item], locale));
      if (!speech || !voice) return;
      speech.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      speech.speak(utterance);
    },
    [locale],
  );
  return { supported, hasVoice, read, stop, allow };
}
