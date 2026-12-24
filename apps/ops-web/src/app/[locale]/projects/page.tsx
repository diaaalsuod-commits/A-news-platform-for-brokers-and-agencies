import { pageTitle } from '@reih/ui/page-title';
import { ProjectsScreen } from '@reih/ui/screens';
import { setRequestLocale } from 'next-intl/server';

type Props = { params: Promise<{ locale: string }> };

export const generateMetadata = pageTitle('content.projects.title');

/** FR-DAT-04: every project, paged by the API. */
export default async function ProjectsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ProjectsScreen />;
}
