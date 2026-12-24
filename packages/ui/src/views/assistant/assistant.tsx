'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { useAssistant } from '../../hooks/use-assistant';
import { useIsPhone } from '../../hooks/use-is-phone';
import type { DisplayPrefs } from '../../view-models/explore-model';
import type { AssistantLinks } from './assistant-answer';
import { AssistantPanel } from './assistant-panel';

/** The assistant over the map (FR-AIA-01): its button, and its panel when it is open. */
export function MapAssistant({
  userId,
  prefs,
  links,
}: {
  userId: string;
  prefs: DisplayPrefs;
  links: AssistantLinks;
}) {
  const t = useTranslations('assistantPanel');
  const phone = useIsPhone();
  const assistant = useAssistant(userId, prefs);
  const { open, setOpen } = assistant;
  const button = useRef<HTMLButtonElement>(null);
  const [opened, setOpened] = useState(false);

  /** Runs once the panel has left the page: a full-screen panel keeps the focus inside while it is there. */
  const afterClose = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (open) return;
    afterClose.current?.();
    afterClose.current = null;
  }, [open]);
  const close = (then: (() => void) | null) => {
    afterClose.current = then;
    setOpen(false);
  };
  /** On a phone the panel covers what the link shows, so it closes first. The conversation stays. */
  const leaving =
    <T extends unknown[]>(link: (...values: T) => void, then: (() => void) | null = null) =>
    (...values: T) => {
      if (phone) close(then);
      link(...values);
    };
  const focusButton = () => button.current?.focus();
  const focusFilters = () =>
    [...document.querySelectorAll<HTMLElement>('.reih-filterbar button')]
      .find((item) => item.offsetParent !== null)
      ?.focus();

  return (
    <>
      <button
        ref={button}
        type="button"
        className="reih-primary reih-assistant-open"
        // The panel has its own title and Close at the same place.
        hidden={open && !phone}
        aria-expanded={open}
        onClick={() => {
          setOpened(true);
          setOpen(true);
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M4 5h16v11H10l-4 4v-4H4z"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
        {t('title')}
      </button>
      {open && (
        <AssistantPanel
          assistant={assistant}
          prefs={prefs}
          takeFocus={opened}
          links={{
            onUnit: leaving(links.onUnit),
            onProject: leaving(links.onProject),
            onMap: leaving(links.onMap, focusButton),
          }}
          onFilters={() => (phone ? close(focusFilters) : focusFilters())}
          onClose={() => close(focusButton)}
        />
      )}
    </>
  );
}
