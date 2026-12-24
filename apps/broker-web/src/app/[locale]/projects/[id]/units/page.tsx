import { pageTitle } from '@reih/ui/page-title';
import { ProjectUnitsScreen } from '@reih/ui/screens';
import { setRequestLocale } from 'next-intl/server';

type Props = { params: Promise<{ locale: string; id: string }> };

export const generateMetadata = pageTitle('project.units.fullList');

/** FR-UNT-03: the full units list of one project (reference 07). */
export default async function ProjectUnitsPage({ params }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  return <ProjectUnitsScreen projectId={id} />;
}
