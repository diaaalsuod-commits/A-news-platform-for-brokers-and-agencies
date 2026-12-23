import { expect, type Locator, type Page, test } from '@playwright/test';
import { messages } from '@reih/i18n';
import { activationLinkFor, inviteAgencyAdmin, OPS, PASSWORD, resetLinkFor } from './support';

const BROKER = 'https://app.localhost';
const ar = messages.ar.auth;

/**
 * Holds every script of the page until release(), as on a slow connection: the server's HTML is on the
 * screen and nothing answers yet.
 */
async function holdScripts(page: Page): Promise<() => Promise<void>> {
  let open: () => void = () => undefined;
  const opened = new Promise<void>((resolve) => (open = resolve));
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    await opened;
    await route.continue();
  });
  return async () => {
    open();
    await page.waitForLoadState('load');
  };
}

/** Every form the browser sent by itself, and every state-changing call to the API. */
function watchSends(page: Page): string[] {
  const sent: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET') sent.push(`${request.method()} ${request.url()}`);
  });
  return sent;
}

/** Tries both ways a user has: the button, and Enter in a field. */
async function trySending(button: Locator, field: Locator) {
  await button.click({ force: true });
  await field.press('Enter');
}

test.describe('forms used before the page is ready', () => {
  for (const [name, origin] of [
    ['Broker Web App', BROKER],
    ['Operations Dashboard', OPS],
  ] as const) {
    test(`FR-ACC-02 NFR-08 ${name}: a log-in typed before the page is ready is kept, not sent, then sent once`, async ({
      page,
    }) => {
      const release = await holdScripts(page);
      const sent = watchSends(page);
      await page.goto(`${origin}/ar/login`, { waitUntil: 'commit' });
      const email = page.getByLabel(ar.login.email);
      const password = page.getByLabel(ar.login.password, { exact: true });
      const submit = page.getByRole('button', { name: ar.login.submit });
      await email.fill('early@example.test');
      await password.fill('early-password-1');

      await expect(submit).toBeDisabled();
      await expect(submit).toHaveAttribute('aria-busy', 'true');
      await expect(submit).toHaveAccessibleDescription(messages.ar.state.loading);
      const before = await submit.boundingBox();
      await trySending(submit, password);
      expect(sent).toEqual([]);
      await expect(page).toHaveURL(`${origin}/ar/login`);

      await release();
      await expect(submit).toBeEnabled();
      await expect(submit).toHaveAttribute('aria-busy', 'false');
      await expect(submit).toHaveAccessibleDescription('');
      expect(await submit.boundingBox(), 'nothing moves').toEqual(before);
      await expect(email).toHaveValue('early@example.test');
      await expect(password).toHaveValue('early-password-1');

      const login = page.waitForRequest(`${origin}/api/v1/auth/login`);
      await password.press('Enter');
      expect((await login).postDataJSON()).toEqual({
        email: 'early@example.test',
        password: 'early-password-1',
      });
      await expect(page.getByRole('main').getByRole('alert')).toHaveText(
        messages.ar.errors.INVALID_CREDENTIALS,
      );
      expect(sent.filter((line) => line.endsWith('/auth/login'))).toHaveLength(1);
    });
  }

  test('FR-ACC-03 NFR-08 forgot password: the email typed before the page is ready is kept, then sent', async ({
    page,
  }) => {
    const release = await holdScripts(page);
    const sent = watchSends(page);
    await page.goto(`${BROKER}/ar/forgot-password`, { waitUntil: 'commit' });
    const email = page.getByLabel(ar.forgot.email);
    const submit = page.getByRole('button', { name: ar.forgot.submit });
    await email.fill('early@example.test');
    await expect(submit).toBeDisabled();
    await trySending(submit, email);
    expect(sent).toEqual([]);

    await release();
    await expect(submit).toBeEnabled();
    await expect(email).toHaveValue('early@example.test');
    const forgot = page.waitForRequest(`${BROKER}/api/v1/auth/forgot`);
    await submit.click();
    expect((await forgot).postDataJSON()).toEqual({ email: 'early@example.test' });
    await expect(page.getByRole('main').getByRole('status')).toBeVisible();
  });

  test('FR-ACC-01 FR-ACC-03 NFR-08 activation and reset show their form only when the page is ready, and it works', async ({
    browser,
  }) => {
    const { email } = inviteAgencyAdmin('ar');
    const context = await browser.newContext({ ignoreHTTPSErrors: true });

    const activate = await context.newPage();
    let release = await holdScripts(activate);
    await activate.goto(await activationLinkFor(email), { waitUntil: 'commit' });
    await expect(activate.getByRole('heading', { name: ar.activate.title })).toBeVisible();
    await expect(activate.locator('form')).toHaveCount(0);
    await release();
    await activate.getByLabel(ar.activate.password, { exact: true }).fill(PASSWORD);
    await activate.getByLabel(ar.activate.confirmPassword).fill(PASSWORD);
    await activate.getByRole('checkbox').check();
    await activate.getByRole('button', { name: ar.activate.submit }).click();
    await expect(activate).toHaveURL(`${BROKER}/ar/login?done=activated`);

    const forgot = await context.newPage();
    await forgot.goto(`${BROKER}/ar/forgot-password`);
    await forgot.getByLabel(ar.forgot.email).fill(email);
    await forgot.getByRole('button', { name: ar.forgot.submit }).click();
    await expect(forgot.getByRole('main').getByRole('status')).toBeVisible();

    const reset = await context.newPage();
    release = await holdScripts(reset);
    await reset.goto(await resetLinkFor(email), { waitUntil: 'commit' });
    await expect(reset.getByRole('heading', { name: ar.reset.title })).toBeVisible();
    await expect(reset.locator('form')).toHaveCount(0);
    await release();
    await expect(reset.getByRole('button', { name: ar.reset.submit })).toBeEnabled();
    await context.close();
  });
});
