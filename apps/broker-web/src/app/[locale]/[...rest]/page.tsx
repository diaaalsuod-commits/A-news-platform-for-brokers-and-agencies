import { notFound } from 'next/navigation';

/** Every address of a language with no page of its own: ../not-found.tsx, in that language. */
export default function UnknownPage(): never {
  notFound();
}
