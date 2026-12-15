'use client';

import type { CardDocument } from '@reih/contracts';
import { useState } from 'react';
import { linksAreOld } from '../../view-models/project-model';

/**
 * FR-PRJ-06: opens or downloads a licensed file behind a signed link. A link works for a few minutes
 * only (SRS 3.2), so one that is too old is replaced first, with a card loaded now.
 */
export function useSignedFiles({
  arrivedAt,
  freshFile,
}: {
  arrivedAt: number;
  /** The same file from a card loaded now; null when the card or the file did not arrive. */
  freshFile: (id: string) => Promise<CardDocument | null>;
}) {
  /** The file that could not be opened. */
  const [failedId, setFailedId] = useState<string | null>(null);

  /** The file with a link that still works; null, with the message, when none arrived. */
  const ready = async (file: CardDocument): Promise<CardDocument | null> => {
    setFailedId(null);
    const fresh = linksAreOld(arrivedAt, Date.now()) ? await freshFile(file.id) : file;
    if (!fresh) setFailedId(file.id);
    return fresh;
  };

  const view = async (file: CardDocument) => {
    // Opened during the click itself: a browser blocks a tab that opens after an answer arrives.
    const tab = window.open('', '_blank');
    if (!tab) {
      setFailedId(file.id);
      return;
    }
    const fresh = await ready(file);
    if (!fresh) {
      tab.close();
      return;
    }
    tab.opener = null;
    tab.location.replace(new URL(fresh.url, window.location.href).href);
  };

  const download = async (file: CardDocument) => {
    const fresh = await ready(file);
    if (!fresh) return;
    const link = document.createElement('a');
    link.href = fresh.downloadUrl;
    link.download = '';
    link.click();
  };

  return { failedId, ready, view, download };
}
