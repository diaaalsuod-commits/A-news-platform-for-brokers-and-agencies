import { getTranslations } from 'next-intl/server';
import type { AppKind } from './utils/app-config';

/**
 * WCAG 2.4.2: each page's own title in the language of its address, such as "المشاريع · REIH للعمليات";
 * the layout adds the app's name. key is the message of the screen's heading. The page of one record takes
 * the name of its screen: the record's own name is known only after the log-in, in the browser.
 *
 * homeOf: for the page beside the layout itself, which the layout's template does not reach (Next.js).
 */
export const pageTitle =
  (key: string, homeOf?: AppKind) =>
  async ({
    params,
  }: {
    params: Promise<{ locale: string }>;
  }): Promise<{ title: string | { absolute: string } }> => {
    const { locale } = await params;
    const t = await getTranslations({ locale });
    return { title: homeOf ? { absolute: `${t(key)} · ${t(`${homeOf}.title`)}` } : t(key) };
  };
