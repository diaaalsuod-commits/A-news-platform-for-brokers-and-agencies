import { pageTitle } from '@reih/ui/page-title';
import { notFound } from 'next/navigation';

export const generateMetadata = pageTitle('errorPages.notFound.title');

/** Every address of a language with no page of its own: ../not-found.tsx, in that language. */
export default function UnknownPage(): never {
  notFound();
}
