import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Browser, expect, type Locator, type Page, test } from '@playwright/test';
import { messages } from '@reih/i18n';
import {
  activateAndLogIn,
  apiCall,
  createDataOperator,
  inviteAgencyAdmin,
  OPS,
  useLocalMapStyle,
} from '../tests/support';

/**
 * Keyboard review (design phase D4, NFR-14), not part of `pnpm e2e`: on the screens of the design
 * review, in English and Arabic, Tab goes through the page and must reach every control, each with a
 * visible focus ring; a dialog opened from the keyboard keeps Tab and Shift+Tab inside, Esc closes
 * it and the focus goes back to its opener; tab lists move with the arrow keys of the reading
 * direction. Run after the capture (capture.spec.ts makes the fictional records it opens):
 * `pnpm --filter @reih/e2e exec playwright test -c playwright.screens.config.ts keyboard`.
 * The findings also go to test-results/keyboard-review.json.
 */
const BROKER = 'https://app.localhost';
const LANGS = ['en', 'ar'] as const;
type Lang = (typeof LANGS)[number];

interface Stop {
  key: string;
  what: string;
  ring: boolean;
  shown: boolean;
}

const findings: string[] = [];
const walked: Record<string, number> = {};

function note(where: string, problem: string) {
  findings.push(`${where}: ${problem}`);
}

/** Marks every control a keyboard user must reach and returns how each is described. */
async function markControls(page: Page): Promise<Record<string, string>> {
  return page.evaluate(() => {
    const described: Record<string, string> = {};
    const candidates = document.querySelectorAll<HTMLElement>(
      'a[href], button, input, select, textarea, summary, [tabindex]',
    );
    let index = 0;
    for (const element of candidates) {
      element.removeAttribute('data-kb');
      if (element.closest('dialog:not([open])') || element.closest('[inert]')) continue;
      if (element.closest('nextjs-portal')) continue;
      if ((element as HTMLButtonElement).disabled) continue;
      if (element.getAttribute('tabindex') === '-1') continue;
      if (element instanceof HTMLInputElement && element.type === 'hidden') continue;
      const style = getComputedStyle(element);
      const box = element.getBoundingClientRect();
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      if (box.width === 0 && box.height === 0 && !element.matches('.reih-skip-link')) continue;
      // One stop per radio group: Tab reaches the group, the arrows move inside it.
      const key =
        element instanceof HTMLInputElement && element.type === 'radio' && element.name
          ? `radio:${element.name}`
          : `kb${index++}`;
      element.setAttribute('data-kb', key);
      const name =
        element.getAttribute('aria-label') ??
        (element as HTMLInputElement).labels?.[0]?.textContent ??
        element.textContent ??
        '';
      described[key] = `${element.tagName.toLowerCase()} "${name.trim().slice(0, 50)}"`;
    }
    return described;
  });
}

/** What has the focus now: its mark, whether a focus ring is drawn and whether it can be seen. */
async function focused(page: Page): Promise<Stop | null> {
  return page.evaluate(() => {
    const element = document.activeElement as HTMLElement | null;
    if (!element || element === document.body) return null;
    const style = getComputedStyle(element);
    const outline = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2;
    const shadow = style.boxShadow !== 'none';
    // A control drawn by its label (a styled checkbox) shows the ring on the label instead.
    const holder = element.closest('label');
    const holderStyle = holder ? getComputedStyle(holder) : null;
    const viaLabel =
      holderStyle !== null &&
      ((holderStyle.outlineStyle !== 'none' && parseFloat(holderStyle.outlineWidth) >= 2) ||
        holderStyle.boxShadow !== 'none');
    const box = element.getBoundingClientRect();
    const name = element.getAttribute('aria-label') ?? element.textContent ?? '';
    return {
      key: element.getAttribute('data-kb') ?? `(unmarked ${element.tagName.toLowerCase()})`,
      what: `${element.tagName.toLowerCase()} "${name.trim().slice(0, 50)}"`,
      // :focus-within too: a date field's calendar button has the focus inside the field.
      ring:
        (element.matches(':focus-visible') || element.matches(':focus-within')) &&
        (outline || shadow || viaLabel),
      shown: box.width > 1 && box.height > 1,
    };
  });
}

/** Tab from the top of the page to its end: every control reached, each with a visible ring. */
async function walk(page: Page, where: string) {
  // Marking before React has hydrated adds data-kb to the server's HTML, and React reports a
  // hydration mismatch (with the dev overlay): wait until the page has loaded.
  await page.waitForLoadState('networkidle');
  const controls = await markControls(page);
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    window.scrollTo(0, 0);
  });
  // A fresh starting point at the top of the document.
  await page.locator('body').evaluate((body) => {
    body.setAttribute('tabindex', '-1');
    body.focus();
    body.removeAttribute('tabindex');
  });
  const reached = new Set<string>();
  const total = Object.keys(controls).length;
  let first: string | null = null;
  for (let step = 0; step < total * 2 + 20; step++) {
    await page.keyboard.press('Tab');
    const stop = await focused(page);
    if (!stop) {
      if (reached.size > 0) break;
      continue;
    }
    if (stop.key === first) break;
    first ??= stop.key;
    if (!stop.ring) note(where, `no visible focus ring on ${stop.what}`);
    if (!stop.shown) note(where, `focus on a control that cannot be seen: ${stop.what}`);
    reached.add(stop.key);
  }
  for (const [key, what] of Object.entries(controls)) {
    if (!reached.has(key)) note(where, `not reached with Tab: ${what}`);
  }
  walked[where] = reached.size;
}

/**
 * Opens a dialog from the keyboard: focus inside, Tab and Shift+Tab kept inside, Esc returns.
 * `within` names the dialog: a modal <dialog>, or a popover with role="dialog" (the map filters).
 */
async function dialog(page: Page, opener: Locator, where: string, within = 'dialog[open]') {
  await opener.focus();
  await page.keyboard.press('Enter');
  const open = page.locator(within);
  await expect(open).toBeVisible();
  const inside = () =>
    page.evaluate((selector) => {
      const element = document.activeElement;
      if (!element || element === document.body) return 'body';
      return element.closest(selector) ? 'inside' : 'outside';
    }, within);
  if ((await inside()) !== 'inside') note(where, 'the focus did not move into the dialog');
  for (const key of ['Tab', 'Shift+Tab']) {
    for (let step = 0; step < 25; step++) {
      await page.keyboard.press(key);
      const place = await inside();
      if (place === 'outside') {
        note(where, `${key} left the dialog for the page behind it`);
        break;
      }
      const stop = await focused(page);
      if (stop && !stop.ring) note(where, `no visible focus ring in the dialog on ${stop.what}`);
    }
  }
  await page.keyboard.press('Escape');
  await expect(open).toHaveCount(0);
  const back = await opener.evaluate((element) => element === document.activeElement);
  if (!back) note(where, 'after Esc the focus did not go back to the control that opened it');
}

/** The selected tab moves on with the arrow key of the reading direction (left in Arabic). */
async function tabList(page: Page, lang: Lang, where: string) {
  const selected = page.getByRole('tab', { selected: true });
  const before = await selected.textContent();
  await selected.focus();
  await page.keyboard.press(lang === 'ar' ? 'ArrowLeft' : 'ArrowRight');
  const after = page.getByRole('tab', { selected: true });
  await expect(after)
    .not.toHaveText(before ?? '', { timeout: 3_000 })
    .catch(() => undefined);
  const moved = (await after.textContent()) !== before;
  const holdsFocus = await after.evaluate((element) => element === document.activeElement);
  if (!moved || !holdsFocus) note(where, 'the forward arrow key did not move to the next tab');
  await page.keyboard.press(lang === 'ar' ? 'ArrowRight' : 'ArrowLeft');
}

async function settle(page: Page, lang: Lang) {
  const copy = messages[lang].state;
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  await expect(page.getByText(copy.loading, { exact: true })).toHaveCount(0);
  await expect(page.getByText(copy.checkingSession, { exact: true })).toHaveCount(0);
}

async function setLanguage(page: Page, lang: Lang) {
  expect((await apiCall(page, 'patch', '/me/preferences', { language: lang })).status).toBe(200);
}

/** Console errors and page errors: the dev overlay (nextjs-portal) appears for these. */
function watchErrors(page: Page, who: string) {
  page.on('console', (message) => {
    // The browser's own line for a refused request (the 401 of the session check before log in,
    // the 422 of a refused Publish) is the network log, not an error of the page.
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) {
      note(`${who} ${page.url()}`, `console error: ${message.text()}`);
    }
  });
  page.on('pageerror', (error) => note(`${who} ${page.url()}`, `page error: ${error.message}`));
}

async function freshPage(browser: Browser): Promise<Page> {
  return (await browser.newContext({ ignoreHTTPSErrors: true })).newPage();
}

test.describe.serial('keyboard review', () => {
  let operator: Page;
  let admin: Page;
  let broker: Page;
  let projectId = '';
  let developerId = '';

  test.afterAll(() => {
    mkdirSync('test-results', { recursive: true });
    writeFileSync(
      join('test-results', 'keyboard-review.json'),
      JSON.stringify({ walked, findings }, null, 2),
    );
  });

  test('set-up: users', async ({ browser }) => {
    ({ operator, admin } = await createDataOperator(browser));
    broker = await activateAndLogIn(browser, inviteAgencyAdmin('en').email);
    watchErrors(operator, 'operator');
    watchErrors(admin, 'admin');
    watchErrors(broker, 'agency admin');
    const find = async (path: string, name: string) => {
      const origin = new URL(operator.url()).origin;
      const response = await operator.request.get(
        `${origin}/api/v1${path}?pageSize=100&q=${encodeURIComponent(name)}`,
      );
      const body = (await response.json()) as { items: { id: string; nameEn: string }[] };
      const item = body.items.find((entry) => entry.nameEn === name);
      expect(item, `${name} (made by the capture)`).toBeTruthy();
      return item!.id;
    };
    projectId = await find('/content/projects', 'Harbour Edge Tower');
    developerId = await find('/content/developers', 'Noor Crest Properties');
  });

  test('log in', async ({ browser }) => {
    const page = await freshPage(browser);
    watchErrors(page, 'visitor');
    for (const lang of LANGS) {
      for (const app of [OPS, BROKER]) {
        await page.goto(`${app}/${lang}/login`);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await walk(page, `${new URL(app).host} login ${lang}`);
      }
    }
  });

  test('data operator: developers, project editor, needs verification', async () => {
    await useLocalMapStyle(operator);
    for (const lang of LANGS) {
      const content = messages[lang].content;
      await setLanguage(operator, lang);

      await operator.goto(`${OPS}/${lang}/developers`);
      await settle(operator, lang);
      await walk(operator, `developers ${lang}`);
      await dialog(
        operator,
        operator.getByRole('button', { name: content.developers.new }),
        `developers ${lang}, New developer dialog`,
      );
      await operator.goto(`${OPS}/${lang}/developers/${developerId}`);
      await settle(operator, lang);
      await walk(operator, `developer ${lang}`);

      const project = `${OPS}/${lang}/projects/${projectId}`;
      for (const tab of ['details', 'amenities', 'media', 'plans', 'units'] as const) {
        await operator.goto(`${project}?tab=${tab}`);
        await settle(operator, lang);
        await expect(operator.getByRole('tab', { selected: true })).toHaveText(
          content.projects.tabs[tab],
        );
        await walk(operator, `project ${tab} ${lang}`);
        if (tab === 'details') await tabList(operator, lang, `project tabs ${lang}`);
      }
      await operator.goto(`${project}?tab=units`);
      await settle(operator, lang);
      await dialog(
        operator,
        operator.getByRole('button', { name: content.projects.units.new }),
        `project units ${lang}, New unit dialog`,
      );
      await dialog(
        operator,
        operator
          .getByRole('row')
          .filter({ hasText: '1204' })
          .getByRole('button', { name: content.projects.units.history.open }),
        `project units ${lang}, unit history dialog`,
      );
      await dialog(
        operator,
        operator.getByRole('button', { name: content.projects.actions.publish }),
        `project ${lang}, publish checklist dialog`,
      );
      await dialog(
        operator,
        operator.getByRole('button', { name: content.projects.actions.verify }),
        `project ${lang}, Verify dialog`,
      );

      await operator.goto(`${OPS}/${lang}/needs-verification`);
      await settle(operator, lang);
      await walk(operator, `needs verification ${lang}`);
      await dialog(
        operator,
        operator.getByRole('button', { name: content.needsVerification.verify }).first(),
        `needs verification ${lang}, Verify dialog`,
      );
    }
  });

  test('agency admin: agency settings', async () => {
    for (const lang of LANGS) {
      const tabs = messages[lang].agencySettings.tabs;
      await setLanguage(broker, lang);
      await broker.goto(`${BROKER}/${lang}/agency-settings`);
      await settle(broker, lang);
      await walk(broker, `agency branding ${lang}`);
      await tabList(broker, lang, `agency tabs ${lang}`);
      for (const [name, label] of [
        ['members', tabs.members],
        ['invitations', tabs.invitations],
      ] as const) {
        await broker.getByRole('tab', { name: label }).click();
        await settle(broker, lang);
        await walk(broker, `agency ${name} ${lang}`);
      }
    }
  });

  test('broker: map explorer', async () => {
    await useLocalMapStyle(broker);
    // A published project to open, from the map's own answer for the whole of Syria.
    const origin = new URL(broker.url()).origin;
    const answer = (await (
      await broker.request.get(`${origin}/api/v1/map/projects?bbox=35.5,32.2,42.5,37.4`)
    ).json()) as {
      features: {
        geometry: { coordinates: [number, number] };
        properties: { id: string; name: string };
      }[];
    };
    // A demo project, not one the e2e tests left in the desert.
    const project = answer.features.find((item) => !item.properties.name.startsWith('E2E'));
    expect(project, 'a published project').toBeTruthy();
    // A project with units, for the panel's tabs and the units list (P6.3).
    const withUnits = await Promise.all(
      answer.features
        .filter((item) => !item.properties.name.startsWith('E2E'))
        .slice(0, 12)
        .map(async ({ properties }) => {
          const units = (await (
            await broker.request.get(`${origin}/api/v1/projects/${properties.id}/units?pageSize=1`)
          ).json()) as { total?: number };
          return units.total ? properties.id : null;
        }),
    );
    const projectWithUnits = withUnits.find((found) => found !== null);
    expect(projectWithUnits, 'a published project with available units').toBeTruthy();
    for (const lang of LANGS) {
      const explore = messages[lang].explore;
      await setLanguage(broker, lang);
      await broker.goto(`${BROKER}/${lang}/map`);
      await settle(broker, lang);
      const region = broker.getByRole('region', { name: explore.region });
      await expect(region).toHaveAttribute('aria-busy', 'false');
      await walk(broker, `map ${lang}`);
      const chips = broker.getByRole('group', { name: explore.filters.label });
      for (const group of ['location', 'price', 'unit'] as const) {
        await dialog(
          broker,
          chips.getByRole('button', { name: new RegExp(`^${explore.filters.group[group]}`) }),
          `map ${lang}, ${group} filter popover`,
          '.reih-popover[role="dialog"]',
        );
      }
      // Search with the keyboard: the project opens in the panel, Esc gives the focus to its pin.
      const box = broker.getByRole('combobox', { name: explore.search.label });
      await box.focus();
      await broker.keyboard.type(project!.properties.name.slice(0, 12));
      await expect(broker.getByRole('listbox')).toBeVisible();
      await broker.keyboard.press('ArrowDown');
      await broker.keyboard.press('Enter');
      const panel = broker.getByRole('complementary');
      await expect(panel).toBeVisible();
      const inPanel = await panel.evaluate((element) => element.contains(document.activeElement));
      if (!inPanel)
        note(`map ${lang}`, 'a project picked in search did not move the focus to its panel');
      // The map eases to the project and loads its box: walk once it has stopped.
      await expect
        .poll(() =>
          broker.evaluate(
            () =>
              (JSON.parse(sessionStorage.getItem('reih.explore.v2') ?? '{}').view?.zoom ?? 0) >= 15,
          ),
        )
        .toBe(true);
      await expect(region).toHaveAttribute('aria-busy', 'false');
      await walk(broker, `map ${lang} with the panel`);
      await panel.getByRole('heading').focus();
      await broker.keyboard.press('Escape');
      await expect(panel).toHaveCount(0);
      const onPin = await broker.evaluate(() =>
        Boolean(document.activeElement?.classList.contains('reih-pin')),
      );
      if (!onPin) note(`map ${lang}`, 'after Esc in the panel the focus did not go to the pin');

      // Every tab of the panel, then the full units list with a unit open beside it.
      await box.focus();
      await broker.keyboard.type(project!.properties.name.slice(0, 12));
      await expect(broker.getByRole('listbox')).toBeVisible();
      await broker.keyboard.press('ArrowDown');
      await broker.keyboard.press('Enter');
      const tabs = panel.getByRole('tab');
      await expect(tabs).toHaveCount(6);
      await tabList(broker, lang, `project panel tabs ${lang}`);
      for (let index = 1; index < 6; index += 1) {
        await tabs.nth(index).click();
        await walk(broker, `project panel tab ${index + 1} ${lang}`);
      }
      await broker.goto(`${BROKER}/${lang}/projects/${projectWithUnits}/units`);
      await settle(broker, lang);
      const row = broker.locator('tbody tr').first().getByRole('button');
      await row.focus();
      await broker.keyboard.press('Enter');
      await expect(broker.getByRole('article').getByRole('heading')).toBeFocused();
      await walk(broker, `units list ${lang}`);
    }
  });

  test('broker: catalog library and builder (P7.3)', async () => {
    // A catalog with a demo project and one of its units (NFR-14 names the catalog builder).
    const origin = new URL(broker.url()).origin;
    const answer = (await (
      await broker.request.get(`${origin}/api/v1/map/projects?bbox=35.5,32.2,42.5,37.4`)
    ).json()) as { features: { properties: { id: string; name: string } }[] };
    let unit: { projectId: string; unitId: string } | null = null;
    for (const { properties } of answer.features.filter(
      (item) => !item.properties.name.startsWith('E2E'),
    )) {
      const units = (await (
        await broker.request.get(`${origin}/api/v1/projects/${properties.id}/units?pageSize=1`)
      ).json()) as { items?: { id: string }[] };
      if (units.items?.[0]) {
        unit = { projectId: properties.id, unitId: units.items[0].id };
        break;
      }
    }
    expect(unit, 'a published project with units').toBeTruthy();
    const created = await apiCall(broker, 'post', '/catalogs', { title: 'Keyboard review' });
    expect(created.status).toBe(201);
    const catalogId = created.body.id as string;
    expect((await apiCall(broker, 'post', `/catalogs/${catalogId}/items`, unit!)).status).toBe(201);
    for (const lang of LANGS) {
      const copy = messages[lang].catalogs;
      await setLanguage(broker, lang);
      await broker.goto(`${BROKER}/${lang}/catalogs`);
      await settle(broker, lang);
      await walk(broker, `catalog library ${lang}`);
      await dialog(
        broker,
        broker.getByRole('button', { name: copy.new }),
        `catalog library ${lang}, New catalog dialog`,
      );
      await dialog(
        broker,
        broker
          .getByRole('button', {
            name: copy.library.moreLabel.replace('{title}', 'Keyboard review'),
          })
          .first(),
        `catalog library ${lang}, More actions dialog`,
      );
      await broker.goto(`${BROKER}/${lang}/catalogs/${catalogId}`);
      await settle(broker, lang);
      await walk(broker, `catalog builder ${lang}`);
      await dialog(
        broker,
        broker.getByRole('button', { name: copy.builder.rename, exact: true }),
        `catalog builder ${lang}, Rename dialog`,
      );
    }
    await broker.request.delete(`${origin}/api/v1/catalogs/${catalogId}`, {
      headers: {
        'x-csrf-token': (
          (await (await broker.request.get(`${origin}/api/v1/auth/csrf`)).json()) as {
            token: string;
          }
        ).token,
      },
    });
  });

  test('platform admin: staff', async () => {
    for (const lang of LANGS) {
      await setLanguage(admin, lang);
      await admin.goto(`${OPS}/${lang}/staff`);
      await settle(admin, lang);
      await walk(admin, `staff ${lang}`);
      await dialog(
        admin,
        admin.getByRole('button', { name: messages[lang].accounts.changeRole }).first(),
        `staff ${lang}, Change role dialog`,
      );
    }
  });

  test('findings', () => {
    console.log(`KEYBOARD_WALKED ${JSON.stringify(walked)}`);
    console.log(`KEYBOARD_FINDINGS ${findings.length}\n${findings.join('\n')}`);
    expect(findings).toEqual([]);
  });
});
