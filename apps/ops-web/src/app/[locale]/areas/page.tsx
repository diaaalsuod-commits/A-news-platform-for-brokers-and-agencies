import { pageTitle } from '@reih/ui/page-title';
import { AreasScreen } from '@reih/ui/screens';
import { setRequestLocale } from 'next-intl/server';

type Props = { params: Promise<{ locale: string }> };

export const generateMetadata = pageTitle('content.areas.title');

/** FR-DAT-03, FR-LOC-04: governorates and districts. */
export default async function AreasPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <AreasScreen />;
}
