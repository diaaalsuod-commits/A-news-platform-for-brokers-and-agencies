'use client';

import { useTranslations } from 'next-intl';
import { AuthGate } from '../../shell';

/** FR-MAP-01 to FR-MAP-04, FR-FLT-01 to FR-FLT-09: the Broker's map explorer (reference 05). */
export function MapExplorerScreen() {
  return (
    <AuthGate roles={['broker', 'agency_admin']} fullBleed>
      {() => <MapExplorer />}
    </AuthGate>
  );
}

function MapExplorer() {
  const t = useTranslations('explore');
  return (
    <>
      <h1 className="reih-visually-hidden">{t('title')}</h1>
      <section className="reih-explore" aria-label={t('region')} />
    </>
  );
}
