import { redirect } from 'next/navigation';

type Props = { params: Promise<{ locale: string }> };

/** FR-MAP-01: the map explorer is the home of the Broker Web App (P5.2). */
export default async function HomePage({ params }: Props) {
  const { locale } = await params;
  redirect(`/${locale}/map`);
}
