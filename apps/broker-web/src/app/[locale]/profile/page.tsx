import { pageTitle } from '@reih/ui/page-title';
import { ProfileScreen } from '@reih/ui/screens';
import { setRequestLocale } from 'next-intl/server';

type Props = { params: Promise<{ locale: string }> };

export const generateMetadata = pageTitle('profile.title');

export default async function ProfilePage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ProfileScreen />;
}
