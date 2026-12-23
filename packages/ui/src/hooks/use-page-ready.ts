'use client';

import { useSyncExternalStore } from 'react';

const never = () => () => undefined;

/**
 * False in the HTML the server sends and until React has taken the page over; true from then on, and
 * at once for anything shown later. Before it, a button does nothing and a form would be sent by the
 * browser itself.
 */
export const usePageReady = (): boolean =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
