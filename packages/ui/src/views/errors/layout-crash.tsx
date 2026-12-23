'use client';

import { type Locale, localeDirection, messages } from '@reih/i18n';
import { fontClassName } from '../../font';

/** Arabic first: the language the apps open in (D-04). */
const LANGUAGES: Locale[] = ['ar', 'en'];

/**
 * The whole document when the layout itself broke (each app's global-error.tsx). The language and the
 * providers are gone with it, so it says the same in both languages and needs none of them.
 */
export function LayoutCrashDocument({ onRetry }: { onRetry: () => void }) {
  return (
    <html lang="ar" dir="rtl" className={fontClassName}>
      <body>
        <title>{messages.ar.errorPages.crash.title}</title>
        <main className="reih-auth reih-bilingual">
          {LANGUAGES.map((locale) => {
            const text = messages[locale].errorPages;
            const Title = locale === 'ar' ? 'h1' : 'h2';
            return (
              <section
                key={locale}
                lang={locale}
                dir={localeDirection(locale)}
                className="reih-card reih-narrow"
              >
                <Title>{text.crash.title}</Title>
                <p>{text.crash.body}</p>
                <div className="reih-actions">
                  <button type="button" className="reih-primary" onClick={onRetry}>
                    {text.retry}
                  </button>
                  <a href={`/${locale}`}>{text.home}</a>
                </div>
              </section>
            );
          })}
        </main>
      </body>
    </html>
  );
}
