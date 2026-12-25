import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { messages } from '@reih/i18n';
import { type AnswerKind, type Lang, openMockedMap, QUESTIONS } from '../assistant-mock';
import { SCREENS_DIR } from './catalogue';

const OUT = join(SCREENS_DIR, 'assistant');
const SIZES = {
  desktop: { width: 1440, height: 900 },
  tablet: { width: 820, height: 1180 },
  phone: { width: 390, height: 844 },
};

/** The assistant's panel in each of its states, for the owner's review. Invented answers, no database. */
for (const lang of ['ar', 'en'] as const) {
  for (const [size, viewport] of Object.entries(SIZES)) {
    test(`assistant, ${lang}, ${size}`, async ({ page }) => {
      mkdirSync(OUT, { recursive: true });
      await page.setViewportSize(viewport);
      await page.addInitScript(() => {
        class Microphone extends EventTarget {
          start() {
            Object.assign(window, { heard: this });
          }
          stop() {
            this.dispatchEvent(new Event('end'));
          }
          abort() {}
        }
        Object.assign(window, {
          webkitSpeechRecognition: Microphone,
          SpeechRecognition: undefined,
        });
      });
      const next = await openMockedMap(page, lang);
      const t = messages[lang].assistantPanel;
      await expect(page.locator('.reih-explore-map')).toHaveAttribute('aria-busy', 'false');
      const shot = (name: string) =>
        page.screenshot({ path: join(OUT, `${name}-${lang}-${size}.png`), animations: 'disabled' });
      await shot('0-closed');
      await page.getByRole('button', { name: t.title, exact: true }).click();
      await shot('1-first-time');

      const send = async (kind: AnswerKind) => {
        next.kind = kind;
        await input(page, lang).fill(QUESTIONS[kind][lang]);
        await page.getByRole('button', { name: t.send }).click();
      };
      for (const [name, kind] of [
        ['2-results', 'results'],
        ['3-alternatives', 'alternatives'],
        ['4-clarify', 'clarify'],
        ['5-project', 'project'],
        ['9-chat', 'chat'],
        ['10-vague-places-wish', 'vague'],
        ['11-figures-side-by-side', 'places'],
        ['12-simple-reading', 'basic'],
      ] as const) {
        await send(kind);
        await expect(page.locator('li[data-last] .reih-assistant-question')).toContainText(
          QUESTIONS[kind][lang],
        );
        await shot(name);
        if (kind === 'results') {
          await page.locator('.reih-assistant-log').evaluate((log) => {
            log.scrollTop = log.scrollHeight;
          });
          await shot('2b-results-end');
        }
        await page.getByRole('button', { name: t.newConversation }).click();
      }

      // Listening, with a microphone that is played.
      await page.getByRole('button', { name: t.voice.start }).click();
      await page.evaluate((text) => {
        const results = [[{ transcript: text }]];
        const { heard } = window as unknown as { heard: EventTarget };
        heard.dispatchEvent(Object.assign(new Event('result'), { results }));
      }, QUESTIONS.results[lang]);
      await shot('8-listening');
      await page.getByRole('button', { name: t.voice.stop }).click();

      let release = (): void => undefined;
      next.hold = new Promise((resolve) => (release = resolve));
      await send('unavailable');
      await expect(page.locator('.reih-assistant-waiting')).toHaveText(t.stillWaiting);
      await shot('6-waiting');
      release();
      await expect(page.locator('.reih-assistant-log').getByRole('alert')).toBeVisible();
      await shot('7-unavailable');
    });
  }
}

const input = (page: Page, lang: Lang) =>
  page.getByRole('textbox', { name: messages[lang].assistantPanel.inputLabel });
