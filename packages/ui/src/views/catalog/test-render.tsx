import { messages } from '@reih/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AppProviders } from '../../api/hooks';

/**
 * Component tests of the catalog views (P7.3, owner's answer 5): each view rendered to HTML with the
 * real messages and providers, in one language. Clicks and keys are covered by the e2e tests.
 * Tests mock next/navigation and ../../navigation, which need a running Next.js router.
 */
export function renderIn(
  locale: 'en' | 'ar',
  node: ReactNode,
  /** Answers already in the query cache, by query key, so a view renders with its data. */
  cached: [key: readonly unknown[], data: unknown][] = [],
): string {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  for (const [key, data] of cached) client.setQueryData(key, data);
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={messages[locale]} timeZone="Asia/Damascus">
      <AppProviders
        app="broker"
        links={{ broker: 'https://app.localhost', ops: 'https://ops.localhost' }}
      >
        <QueryClientProvider client={client}>{node}</QueryClientProvider>
      </AppProviders>
    </NextIntlClientProvider>,
  );
}

/** The text of rendered HTML, tags removed, spaces kept single. */
export function textOf(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}
