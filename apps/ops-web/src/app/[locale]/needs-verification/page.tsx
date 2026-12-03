import { NeedsVerificationScreen } from '@reih/ui/screens';
import { setRequestLocale } from 'next-intl/server';

type Props = { params: Promise<{ locale: string }> };

/** FR-DAT-10: stale projects, never verified first, then the oldest verification. */
export default async function NeedsVerificationPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <NeedsVerificationScreen />;
}
