import { expect, type Page, test } from '@playwright/test';
import { messages } from '@reih/i18n';
import {
  activateAndLogIn,
  inviteAgencyAdmin,
  OPS,
  useRealMapStyle,
  watchMissingMessages,
} from './support';

const BROKER = 'https://app.localhost';

test.describe('NFR-08 security headers of the web apps', () => {
  // FR-AIA-06: a broker may speak to the assistant; no page of the Operations Dashboard listens.
  for (const [name, origin, microphone] of [
    ['Broker Web App', BROKER, 'microphone=(self)'],
    ['Operations Dashboard', OPS, 'microphone=()'],
  ] as const) {
    test(`NFR-08 the ${name} sends its headers on a page, on an unknown one and on a file`, async ({
      page,
    }) => {
      const responses = new Map<string, Record<string, string>>();
      page.on('response', (response) => {
        const { pathname } = new URL(response.url());
        if (/^\/_next\/static\/.*\.(js|css)/.test(pathname))
          responses.set('file', response.headers());
      });
      const login = await page.goto(`${origin}/ar/login`);
      responses.set('page', login!.headers());
      const unknown = await page.request.get(`${origin}/ar/no-such-page`);
      expect(unknown.status()).toBe(404);
      responses.set('unknown page', unknown.headers());

      expect([...responses.keys()].sort()).toEqual(['file', 'page', 'unknown page']);
      for (const [what, headers] of responses) {
        const policy = headers['content-security-policy'] ?? '';
        for (const part of [
          "default-src 'self'",
          "object-src 'none'",
          "frame-ancestors 'none'",
          "base-uri 'self'",
          "form-action 'self'",
          "connect-src 'self' https://tiles.openfreemap.org",
        ]) {
          expect(policy.split('; '), `${what}: ${part}`).toContain(part);
        }
        expect(headers['permissions-policy'], what).toBe(
          `camera=(), ${microphone}, geolocation=()`,
        );
        expect(headers['referrer-policy'], what).toBe('same-origin');
        expect(headers['x-content-type-options'], what).toBe('nosniff');
        expect(headers, what).not.toHaveProperty('x-powered-by');
      }
    });
  }

  test('NFR-08 the real map style draws under the policy, and nothing is refused', async ({
    browser,
  }) => {
    const { email } = inviteAgencyAdmin('en');
    const page = await activateAndLogIn(browser, email);
    const refused = watchMissingMessages(page);
    await useRealMapStyle(page);
    const tile = page.waitForResponse(
      (response) => /tiles\.openfreemap\.org\/.*\.(pbf|png)/.test(response.url()) && response.ok(),
    );
    await page.goto(`${BROKER}/ar/map`);
    await tile;
    await expect(page.locator('.reih-explore-map')).toHaveAttribute('aria-busy', 'false');
    expect(refused).toEqual([]);

    // Positive control: a script and a request to another host are refused, and the watcher sees it.
    await askElsewhere(page);
    await expect.poll(() => refused.length).toBeGreaterThanOrEqual(2);
    await page.context().close();
  });

  test('NFR-08 without scripts a log-in cannot be sent, and its form would still be a POST', async ({
    browser,
  }) => {
    const context = await browser.newContext({ ignoreHTTPSErrors: true, javaScriptEnabled: false });
    const page = await context.newPage();
    const addresses: string[] = [];
    page.on('request', (sent) => addresses.push(sent.url()));
    for (const origin of [BROKER, OPS]) {
      await page.goto(`${origin}/en/login`);
      await page.getByLabel(messages.en.auth.login.email).fill('early@example.test');
      const password = page.getByLabel(messages.en.auth.login.password, { exact: true });
      await password.fill('early-password-1');
      await expect(
        page.getByRole('button', { name: messages.en.auth.login.submit }),
      ).toBeDisabled();
      await password.press('Enter');
      await expect(password).toHaveValue('early-password-1');

      // The second line of defence: were the browser to send the form itself, nothing is in the address.
      const sent = page.waitForRequest((candidate) => candidate.method() === 'POST');
      await page.locator('form').evaluate((form: HTMLFormElement) => form.submit());
      expect((await sent).postData()).toContain('early-password-1');
    }
    expect(addresses.filter((url) => /early|password=/.test(url))).toEqual([]);
    await context.close();
  });

  test('NFR-08 a page of ours cannot be shown in a frame', async ({ page }) => {
    // The login page needs no session, so only its header decides whether the frame shows it.
    await page.route('https://frame.localhost/', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: `<iframe src="${OPS}/en/login" title="framed" width="900" height="700"></iframe>`,
      }),
    );
    const heading = page
      .frameLocator('iframe')
      .getByRole('heading', { name: messages.en.auth.login.title, level: 1 });

    await page.goto('https://frame.localhost/');
    // Chromium puts its own error page in a frame whose answer refuses to be framed.
    await expect.poll(() => page.frames()[1]?.url()).toMatch(/^chrome-error:/);
    await expect(heading).toHaveCount(0);

    // Control: the same frame shows the page once the header is taken away.
    await page.route(`${OPS}/en/login`, async (route) => {
      const response = await route.fetch();
      const { 'content-security-policy': _policy, ...headers } = response.headers();
      await route.fulfill({ response, headers });
    });
    await page.goto('https://frame.localhost/');
    await expect(heading).toBeVisible();
  });
});

/** Tries to load a script and to send a request to a host the policy does not name. */
async function askElsewhere(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const script = document.createElement('script');
    script.src = 'https://elsewhere.example/x.js';
    document.head.append(script);
    await fetch('https://elsewhere.example/').catch(() => undefined);
  });
}
