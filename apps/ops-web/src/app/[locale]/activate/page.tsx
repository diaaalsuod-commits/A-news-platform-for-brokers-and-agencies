import { pageTitle } from '@reih/ui/page-title';
import { ActivateScreen } from '@reih/ui/screens';
import { setRequestLocale } from 'next-intl/server';

type Props = { params: Promise<{ locale: string }> };

export const generateMetadata = pageTitle('auth.activate.title');

export default async function ActivatePage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ActivateScreen />;
}
