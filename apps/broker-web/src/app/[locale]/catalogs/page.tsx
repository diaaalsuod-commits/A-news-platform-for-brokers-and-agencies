import { CatalogLibraryScreen } from '@reih/ui/screens';
import { setRequestLocale } from 'next-intl/server';

type Props = { params: Promise<{ locale: string }> };

/** FR-CAT-07: the broker's catalog library (reference 09). */
export default async function CatalogsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <CatalogLibraryScreen />;
}
