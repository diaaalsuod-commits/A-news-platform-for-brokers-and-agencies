'use client';

import { type ReactNode, type RefObject, useEffect, useRef } from 'react';
import { trapTarget } from '../view-models/popover-model';

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/**
 * A panel that opens under the control that opened it (a filter chip, the currency button), shared
 * by every filter group of the map explorer (P5.2, reference file 05b). NFR-14: it is a labelled
 * dialog; the focus moves into it, Tab and Shift+Tab stay inside, Esc closes it, and the focus goes
 * back to the opener. A click outside it closes it too. It is not modal: the map stays visible.
 */
export function Popover({
  open,
  onClose,
  anchor,
  label,
  children,
  className,
}: {
  open: boolean;
  /** Esc, a click outside, or the caller's own buttons. */
  onClose: () => void;
  /** The control that opened it; the focus returns there. */
  anchor: RefObject<HTMLElement | null>;
  /** The dialog's accessible name. */
  label: string;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const latestClose = useRef(onClose);
  latestClose.current = onClose;

  useEffect(() => {
    if (!open) return;
    const panel = ref.current;
    const first =
      panel?.querySelector<HTMLElement>('[autofocus], [data-autofocus]') ??
      panel?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panel)?.focus();

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target || panel?.contains(target) || anchor.current?.contains(target)) return;
      latestClose.current();
    };
    document.addEventListener('pointerdown', onPointerDown);
    const opener = anchor.current;
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      // Back to the opener, unless the user already put the focus somewhere else on purpose.
      const active = document.activeElement;
      if (opener && (!active || active === document.body || panel?.contains(active))) {
        opener.focus();
      }
    };
  }, [open, anchor]);

  if (!open) return null;
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      className={className ? `reih-popover ${className}` : 'reih-popover'}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          onClose();
          return;
        }
        if (event.key !== 'Tab' || !ref.current) return;
        const items = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
          (item) => item.offsetParent !== null || item === document.activeElement,
        );
        const index = items.indexOf(document.activeElement as HTMLElement);
        const target = trapTarget(index, items.length, event.shiftKey);
        if (target !== null) {
          event.preventDefault();
          items[target]?.focus();
        }
      }}
    >
      {children}
    </div>
  );
}
