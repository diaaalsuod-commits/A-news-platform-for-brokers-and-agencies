import { ASSISTANT_MESSAGE_MAX } from '@reih/contracts';
import { messages } from '@reih/i18n';
import { describe, expect, it } from 'vitest';
import { dictated, hasVoiceFor, speechProblem } from './speech-model';

describe('FR-AIA-06 speaking a question', () => {
  it.each([
    ['not-allowed', 'refused'],
    ['service-not-allowed', 'refused'],
    ['audio-capture', 'noMicrophone'],
    ['no-speech', 'noSpeech'],
    ['network', 'noConnection'],
    ['language-not-supported', 'failed'],
    ['something-new', 'failed'],
  ] as const)('"%s" is %s, with a message in both languages', (code, problem) => {
    expect(speechProblem(code)).toBe(problem);
    for (const language of ['ar', 'en'] as const) {
      expect(messages[language].assistantPanel.voice.problem[problem]).toBeTruthy();
    }
  });

  it('our own cancel is no problem', () => {
    expect(speechProblem('aborted')).toBeNull();
  });

  it('what is spoken comes after what was typed, and stays within a message', () => {
    expect(dictated('', ' شقة  بالمزة ')).toBe('شقة بالمزة');
    expect(dictated('شقة بالمزة ', 'بثلاث غرف')).toBe('شقة بالمزة بثلاث غرف');
    expect(dictated('شقة', '')).toBe('شقة');
    expect(dictated('x', 'y'.repeat(400))).toHaveLength(ASSISTANT_MESSAGE_MAX);
  });
});

describe('FR-AIA-06 reading an answer aloud', () => {
  it('needs a voice in the language of the screen, however its code is written', () => {
    const voices = [{ lang: 'en-US' }, { lang: 'ar_SA' }];
    expect(hasVoiceFor(voices, 'ar')).toBe(true);
    expect(hasVoiceFor(voices, 'en')).toBe(true);
    expect(hasVoiceFor([{ lang: 'en-US' }], 'ar')).toBe(false);
    // Aragonese is "an", and "arn" is not Arabic.
    expect(hasVoiceFor([{ lang: 'arn-CL' }], 'ar')).toBe(false);
    expect(hasVoiceFor([], 'ar')).toBe(false);
  });
});
