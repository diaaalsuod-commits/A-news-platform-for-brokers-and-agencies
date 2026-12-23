'use client';

import { CrashScreen } from '@reih/ui/screens';

/** A page that broke while it was drawn; the error itself is never shown. */
export default function PageError({ retry }: { error: unknown; retry: () => void }) {
  return <CrashScreen onRetry={retry} />;
}
