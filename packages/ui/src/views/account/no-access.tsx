'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { useApp, useAppLinks } from '../../api/hooks';
import { otherApp } from '../../utils/app-config';
import { Link } from '../../navigation';
import { PublicFrame } from '../../components/shell';

/**
 * For a user who logged in to the other app: Brokers and Agency Admins work in the Broker Web App,
 * Data Operators and Platform Admins in the Operations Dashboard.
 */
export function NoAccessScreen() {
  const t = useTranslations('noAccess');
  const app = useApp();
  const links = useAppLinks();
  const locale = useLocale();
  const target = otherApp(app);
  const tTarget = useTranslations(target === 'broker' ? 'broker' : 'ops');
  // Not isolated: the app's name is in the page's language ("REIH للعمليات"), and an isolate of its own
  // would read it from left to right, because it starts with a Latin letter.
  const values = { name: tTarget('title'), app: (chunks: ReactNode) => chunks };
  const href = `${links[target].replace(/\/+$/, '')}/${locale}/login`;

  return (
    <PublicFrame>
      <section className="reih-card reih-narrow" aria-labelledby="no-access-title">
        <h1 id="no-access-title">{t('title')}</h1>
        <p>{t.rich('body', values)}</p>
        <p>
          <a className="reih-button-link" href={href}>
            <span>{t.rich('action', values)}</span>
          </a>
        </p>
        <p>
          <Link href="/login">{t('backToLogin')}</Link>
        </p>
      </section>
    </PublicFrame>
  );
}
