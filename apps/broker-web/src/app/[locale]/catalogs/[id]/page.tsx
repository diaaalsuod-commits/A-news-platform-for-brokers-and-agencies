import { CatalogBuilderScreen } from '@reih/ui/screens';
import { setRequestLocale } from 'next-intl/server';

type Props = { params: Promise<{ locale: string; id: string }> };

/** FR-CAT-01 to FR-CAT-06: the catalog builder (reference 10). */
export default async function CatalogPage({ params }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  return <CatalogBuilderScreen catalogId={id} />;
}
