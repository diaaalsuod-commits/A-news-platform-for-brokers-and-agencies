'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { PublicFrame } from '../../components/shell';
import { Link } from '../../navigation';

/** An address with no page behind it, in the language of the address (SRS 3.1). */
export function NotFoundScreen() {
  const t = useTranslations('errorPages.notFound');
  const tPages = useTranslations('errorPages');
  return (
    <PublicFrame>
      <section className="reih-card reih-narrow" aria-labelledby="not-found-title">
        <h1 id="not-found-title">{t('title')}</h1>
        <p>{t('body')}</p>
        <p>
          <Link className="reih-button-link" href="/">
            {tPages('home')}
          </Link>
        </p>
      </section>
    </PublicFrame>
  );
}

/**
 * A page that broke while it was drawn (SRS 3.1, NFR-12): it says so and offers to try again. What went
 * wrong is never shown; the browser's console and the server's log have it.
 */
export function CrashScreen({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations('errorPages.crash');
  const tPages = useTranslations('errorPages');
  const locale = useLocale();
  const queryClient = useQueryClient();
  return (
    <PublicFrame>
      <section className="reih-card reih-narrow" aria-labelledby="crash-title" role="alert">
        <h1 id="crash-title">{t('title')}</h1>
        <p>{t('body')}</p>
        <div className="reih-actions">
          <button
            type="button"
            className="reih-primary"
            onClick={() => {
              // The answer that broke the page is still kept: asked for again, not drawn again.
              queryClient.clear();
              onRetry();
            }}
          >
            {tPages('retry')}
          </button>
          {/* A full load, not a step inside the app that just broke. */}
          <a href={`/${locale}`}>{tPages('home')}</a>
        </div>
      </section>
    </PublicFrame>
  );
}
