import { pageTitle } from '@reih/ui/page-title';
import { CatalogBuilderScreen } from '@reih/ui/screens';
import { setRequestLocale } from 'next-intl/server';

type Props = { params: Promise<{ locale: string; id: string }> };

export const generateMetadata = pageTitle('catalogs.builder.title');

/** FR-CAT-01 to FR-CAT-06: the catalog builder (reference 10). */
export default async function CatalogPage({ params }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  return <CatalogBuilderScreen catalogId={id} />;
}
