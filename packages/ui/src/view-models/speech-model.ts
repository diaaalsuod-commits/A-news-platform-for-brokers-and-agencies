import { ASSISTANT_MESSAGE_MAX } from '@reih/contracts';

/*
 * FR-AIA-06: the rules of speaking and reading aloud as pure functions. The browser's own objects are in
 * hooks/use-speech.ts.
 */

/** The language the browser listens for, from the language of the screen. */
export const SPEECH_LANGUAGE: Record<string, string> = { ar: 'ar-SY', en: 'en-GB' };

/** Why nothing was written: each has its own message (assistantPanel.voice.problem). */
export type SpeechProblem = 'refused' | 'noMicrophone' | 'noSpeech' | 'noConnection' | 'failed';

/** An error code of the Web Speech API. "aborted" is our own cancel, or another tab that listens. */
export function speechProblem(code: string): SpeechProblem | null {
  switch (code) {
    case 'aborted':
      return null;
    case 'not-allowed':
    case 'service-not-allowed':
      return 'refused';
    case 'audio-capture':
      return 'noMicrophone';
    case 'no-speech':
      return 'noSpeech';
    case 'network':
      return 'noConnection';
    default:
      return 'failed';
  }
}

/** The input after speaking: what was typed before stays, and the whole stays within a message. */
export const dictated = (before: string, spoken: string): string =>
  [before.trim(), spoken.replace(/\s+/g, ' ').trim()]
    .filter((part) => part !== '')
    .join(' ')
    .slice(0, ASSISTANT_MESSAGE_MAX);

/** Android writes "ar_SA" where the others write "ar-SA". */
export const hasVoiceFor = (voices: readonly { lang: string }[], locale: string): boolean =>
  voices.some(({ lang }) => lang.toLowerCase().split(/[-_]/)[0] === locale);
