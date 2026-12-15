'use client';

import { type RevealedContact, revealedContactSchema } from '@reih/contracts';
import { useRef, useState } from 'react';
import { useApi } from '../../api/hooks';
import { refusalOf } from '../../view-models/project-model';

export interface ContactReveal {
  busy: boolean;
  revealed: RevealedContact | null;
  error: unknown;
  /** The API will keep refusing: the button goes away until the card opens again. */
  refused: boolean;
}

const HIDDEN: ContactReveal = { busy: false, revealed: null, error: null, refused: false };

export interface Reveals {
  of: (contactId: string) => ContactReveal;
  reveal: (contactId: string) => Promise<void>;
}

/**
 * FR-CNT-01, BR-10: the numbers the user revealed on this project, one contact at a time. They live
 * in this component's state only, so they are gone once the card or the page closes: never in
 * TanStack Query's cache (its mutations keep their answer for minutes after a screen closes), in
 * sessionStorage or in the console.
 */
export function useReveals(projectId: string): Reveals {
  const api = useApi();
  const [contacts, setContacts] = useState<Record<string, ContactReveal>>({});
  /** BR-10: the agency itself was refused, so no contact can be revealed. */
  const [agencyRefused, setAgencyRefused] = useState(false);
  // A double click sends one request, so it writes one row in the reveal log.
  const running = useRef(new Set<string>());

  const of = (contactId: string): ContactReveal => {
    const own = contacts[contactId] ?? HIDDEN;
    return agencyRefused ? { ...own, refused: true } : own;
  };

  const reveal = async (contactId: string) => {
    if (running.current.has(contactId)) return;
    running.current.add(contactId);
    const set = (next: Partial<ContactReveal>) =>
      setContacts((current) => ({ ...current, [contactId]: { ...HIDDEN, ...next } }));
    set({ busy: true });
    try {
      const revealed = await api.post(`/contacts/${contactId}/reveal`, {
        body: { projectId },
        schema: revealedContactSchema,
      });
      set({ revealed });
    } catch (error) {
      const refusal = refusalOf(error);
      if (refusal === 'agency') setAgencyRefused(true);
      set({ error, refused: refusal !== null });
    } finally {
      running.current.delete(contactId);
    }
  };

  return { of, reveal };
}
