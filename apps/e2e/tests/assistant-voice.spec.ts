import { expect, type Page, test } from '@playwright/test';
import { messages } from '@reih/i18n';
import { openMockedMap, QUESTIONS } from '../assistant-mock';
import { useLocalMapStyle } from './support';

/** What the browser's own speech services would do, played by the test. */
interface Played {
  /** Every text that was read aloud, with its language. */
  said: { text: string; lang: string }[];
  /** How often reading was stopped. */
  hushed: number;
  /** The recognition that listens now. */
  recognition: (EventTarget & { lang: string }) | null;
  aborted: number;
}
declare global {
  interface Window {
    played: Played;
  }
}

/**
 * AI-5, FR-AIA-06 with a played microphone and voice: a test cannot speak or hear. The real services are
 * the owner's check by hand. The answers are written in assistant-mock.ts.
 */
async function playSpeech(page: Page, { voices = ['ar-SA', 'en-GB'], recognition = true } = {}) {
  await page.addInitScript(
    ({ voices, recognition }) => {
      const played: Played = { said: [], hushed: 0, recognition: null, aborted: 0 };
      window.played = played;
      const set = (name: string, value: unknown) =>
        Object.defineProperty(window, name, { value, configurable: true });
      class FakeRecognition extends EventTarget {
        lang = '';
        interimResults = false;
        start() {
          played.recognition = this;
        }
        stop() {
          this.dispatchEvent(new Event('end'));
        }
        abort() {
          played.aborted += 1;
          this.dispatchEvent(Object.assign(new Event('error'), { error: 'aborted' }));
          this.dispatchEvent(new Event('end'));
        }
      }
      set('SpeechRecognition', undefined);
      set('webkitSpeechRecognition', recognition ? FakeRecognition : undefined);
      set(
        'SpeechSynthesisUtterance',
        class {
          voice: unknown = null;
          lang = '';
          constructor(readonly text: string) {}
        },
      );
      set(
        'speechSynthesis',
        Object.assign(new EventTarget(), {
          getVoices: () => voices.map((lang) => ({ lang })),
          speak: ({ text, lang }: { text: string; lang: string }) => {
            if (text) played.said.push({ text, lang });
          },
          cancel: () => {
            played.hushed += 1;
          },
        }),
      );
    },
    { voices, recognition },
  );
}
const hear = (page: Page, ...parts: string[]) =>
  page.evaluate((texts) => {
    const results = texts.map((transcript) => [{ transcript }]);
    window.played.recognition!.dispatchEvent(Object.assign(new Event('result'), { results }));
  }, parts);
const fail = (page: Page, error: string) =>
  page.evaluate((code) => {
    const { recognition } = window.played;
    recognition!.dispatchEvent(Object.assign(new Event('error'), { error: code }));
    recognition!.dispatchEvent(new Event('end'));
  }, error);
const played = (page: Page) =>
  page.evaluate(() => ({
    said: window.played.said,
    hushed: window.played.hushed,
    aborted: window.played.aborted,
    lang: window.played.recognition?.lang,
  }));

for (const lang of ['ar', 'en'] as const) {
  const t = messages[lang].assistantPanel;
  const input = (page: Page) => page.getByRole('textbox', { name: t.inputLabel });
  const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
  const open = async (page: Page) => {
    await useLocalMapStyle(page);
    const next = await openMockedMap(page, lang);
    await button(page, t.title).click();
    return next;
  };

  test(`FR-AIA-06 a spoken question appears in the input, is not sent by itself, and gets an answer (${lang})`, async ({
    page,
  }) => {
    await playSpeech(page);
    await open(page);
    const sent: string[] = [];
    page.on('request', (request) => {
      if (request.url().endsWith('/assistant/messages')) sent.push(request.url());
    });
    await expect(page.getByRole('complementary')).toContainText(t.voice.notice);
    await expect(page.getByRole('complementary')).toContainText(t.notice);

    await button(page, t.voice.start).click();
    await expect(page.getByText(t.voice.listening)).toBeVisible();
    expect((await played(page)).lang).toBe(lang === 'ar' ? 'ar-SY' : 'en-GB');
    const question = QUESTIONS.results[lang];
    // It is written while it is spoken; every result holds the whole text so far.
    await hear(page, question.slice(0, 6));
    await expect(input(page)).toHaveValue(question.slice(0, 6).trim());
    await hear(page, question);
    await button(page, t.voice.stop).click();
    await expect(page.getByText(t.voice.listening)).toHaveCount(0);
    await expect(input(page)).toHaveValue(question);
    await expect(input(page)).toBeFocused();
    await expect(input(page)).toBeEditable();
    expect(sent).toEqual([]);

    // Corrected, then sent by the broker.
    await input(page).pressSequentially('!');
    await input(page).press('Enter');
    await expect(page.locator('.reih-assistant-question')).toContainText(`${question}!`);
    expect(sent).toHaveLength(1);
    // Spoken answers are off until they are turned on.
    expect((await played(page)).said).toEqual([]);
  });

  test(`FR-AIA-06 what was typed stays before what is spoken (${lang})`, async ({ page }) => {
    await playSpeech(page);
    await open(page);
    await input(page).fill('A');
    await button(page, t.voice.start).click();
    await hear(page, 'B', 'C');
    await button(page, t.voice.stop).click();
    await expect(input(page)).toHaveValue('A B C');
  });

  test(`FR-AIA-06 a refused microphone, silence and no connection have their own message (${lang})`, async ({
    page,
  }) => {
    await playSpeech(page);
    await open(page);
    const { problem } = t.voice;
    for (const [code, text] of [
      ['not-allowed', problem.refused],
      ['no-speech', problem.noSpeech],
      ['network', problem.noConnection],
      ['audio-capture', problem.noMicrophone],
    ] as const) {
      await button(page, t.voice.start).click();
      await fail(page, code);
      await expect(page.locator('.reih-assistant-form').getByRole('alert')).toHaveText(text);
      await expect(page.getByText(t.voice.listening)).toHaveCount(0);
    }
    // Stopped before a word was heard.
    await button(page, t.voice.start).click();
    await button(page, t.voice.stop).click();
    await expect(page.locator('.reih-assistant-form').getByRole('alert')).toHaveText(
      problem.noSpeech,
    );
  });

  test(`FR-AIA-06 spoken answers: off at first, the short summary only, and they stop (${lang})`, async ({
    page,
  }) => {
    await playSpeech(page);
    const next = await open(page);
    const voice = button(page, t.voice.readAloudLabel);
    await expect(voice).toHaveAttribute('aria-pressed', 'false');
    await voice.click();
    await expect(voice).toHaveAttribute('aria-pressed', 'true');

    const ask = async (kind: 'results' | 'project') => {
      next.kind = kind;
      await input(page).fill(QUESTIONS[kind][lang]);
      await input(page).press('Enter');
      await expect(page.locator('li[data-last] .reih-assistant-question')).toContainText(
        QUESTIONS[kind][lang],
      );
    };
    await ask('results');
    await expect
      .poll(async () => (await played(page)).said)
      .toEqual([{ text: `summary: results`, lang: lang === 'ar' ? 'ar-SA' : 'en-GB' }]);

    const before = (await played(page)).hushed;
    await ask('project');
    const after = await played(page);
    // Stopped for the question, then the new summary.
    expect(after.hushed).toBeGreaterThan(before);
    expect(after.said.map(({ text }) => text)).toEqual(['summary: results', 'summary: project']);

    // It does not speak into the microphone, and it is silent once the panel is closed.
    await button(page, t.voice.start).click();
    await expect.poll(async () => (await played(page)).hushed).toBeGreaterThan(after.hushed);
    const listening = await played(page);
    await button(page, t.close).click();
    await expect
      .poll(async () => await played(page))
      .toMatchObject({ aborted: listening.aborted + 1 });
    expect((await played(page)).hushed).toBeGreaterThan(listening.hushed);
  });

  test(`FR-AIA-06 without a voice in this language a note says so, and nothing is read (${lang})`, async ({
    page,
  }) => {
    await playSpeech(page, { voices: ['fr-FR'] });
    await open(page);
    await expect(page.getByText(t.voice.noVoice)).toHaveCount(0);
    await button(page, t.voice.readAloudLabel).click();
    await expect(page.getByText(t.voice.noVoice)).toBeVisible();
    await input(page).fill(QUESTIONS.results[lang]);
    await input(page).press('Enter');
    await expect(page.locator('.reih-assistant-unit')).toHaveCount(5);
    expect((await played(page)).said).toEqual([]);
  });

  test(`FR-AIA-06 no microphone button without speech recognition, and typing works (${lang})`, async ({
    page,
  }) => {
    await playSpeech(page, { recognition: false });
    await open(page);
    await expect(button(page, t.send)).toBeVisible();
    await expect(button(page, t.voice.start)).toHaveCount(0);
    await expect(page.getByText(t.voice.notice)).toHaveCount(0);
    await expect(page.getByRole('complementary')).toContainText(t.notice);
    await input(page).fill(QUESTIONS.results[lang]);
    await input(page).press('Enter');
    await expect(page.locator('.reih-assistant-unit')).toHaveCount(5);
  });
}
