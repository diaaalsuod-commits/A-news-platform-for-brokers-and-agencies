'use client';

import { LayoutCrashDocument } from '@reih/ui/screens';
import '@reih/ui/styles.css';

/** The layout itself broke; the error is never shown. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return <LayoutCrashDocument onRetry={retry} />;
}
