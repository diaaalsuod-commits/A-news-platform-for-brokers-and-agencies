'use client';

import type { CardSellerContact, ProjectCard, RevealedContact } from '@reih/contracts';
import { useLocale, useTranslations } from 'next-intl';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { useErrorText } from '../../api/hooks';
import { Ltr } from '../../components/text';
import { initials, languageNames, whatsappLink } from '../../view-models/project-model';
import { SignedImage } from './signed-image';
import type { ContactReveal, Reveals } from '../../hooks/use-reveals';

/**
 * FR-PRJ-07, FR-CNT-01, FR-CNT-03 (references 06 and 07): the developer and the sales managers of
 * the project. Their numbers are not in the card at all; Reveal asks the API for one contact's, and
 * every reveal is logged.
 */
export function SellerSection({
  seller,
  reveals,
  reload,
  focusRequest = 0,
}: {
  seller: ProjectCard['seller'];
  reveals: Reveals;
  reload: () => Promise<ProjectCard | null>;
  /** Grows each time Contact is pressed on a unit: the section takes the focus (FR-UNT-04). */
  focusRequest?: number;
}) {
  const t = useTranslations('project.seller');
  const section = useRef<HTMLDivElement>(null);
  const { developer, contacts } = seller;

  useEffect(() => {
    if (focusRequest === 0) return;
    // In the next frame: a dialog that closes with the same click gives the focus to its opener first.
    const frame = requestAnimationFrame(() => {
      section.current?.scrollIntoView({ block: 'nearest' });
      section.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusRequest]);

  const logo = (
    <span className="reih-seller-logo" aria-hidden="true">
      <bdi>{initials(developer.name)}</bdi>
    </span>
  );
  return (
    <div ref={section} tabIndex={-1} role="group" aria-label={t('label')} className="reih-seller">
      <div className="reih-seller-developer">
        {developer.logoUrl ? (
          <SignedImage
            key={developer.id}
            className="reih-seller-logo"
            url={developer.logoUrl}
            // The name is beside it.
            alt=""
            fallback={logo}
            freshUrl={async () => (await reload())?.seller.developer.logoUrl ?? null}
          />
        ) : (
          logo
        )}
        <div>
          <b>
            <bdi>{developer.name}</bdi>
          </b>
          <p className="reih-unit-row-note">{t('role')}</p>
        </div>
      </div>
      {contacts.length === 0 ? (
        <p role="status" className="reih-muted">
          {t('empty')}
        </p>
      ) : (
        <>
          <ul>
            {contacts.map((contact) => (
              <Contact
                key={contact.id}
                contact={contact}
                state={reveals.of(contact.id)}
                onReveal={() => void reveals.reveal(contact.id)}
              />
            ))}
          </ul>
          <p className="reih-hint">{t('logged')}</p>
        </>
      )}
    </div>
  );
}

function Contact({
  contact,
  state,
  onReveal,
}: {
  contact: CardSellerContact;
  state: ContactReveal;
  onReveal: () => void;
}) {
  const t = useTranslations('project.seller');
  const tInfo = useTranslations('project.info');
  const locale = useLocale();
  const errorText = useErrorText();
  const result = useRef<HTMLElement>(null);
  const { busy, revealed, error, refused } = state;
  const asked = useRef(false);

  // The button that had the focus is gone: the number takes it, or the reason there is none.
  const answered = !busy && (revealed !== null || (error !== null && refused));
  useEffect(() => {
    if (!answered || !asked.current) return;
    asked.current = false;
    result.current?.focus({ preventScroll: true });
    // The whole contact: Call, WhatsApp and Copy are below the number.
    result.current?.closest('li')?.scrollIntoView({ block: 'nearest' });
  }, [answered]);

  const languages = languageNames(contact.languages, locale).join(tInfo('separator'));
  return (
    <li className="reih-contact">
      <div className="reih-contact-head">
        <div>
          <b>
            <bdi>{contact.fullName}</bdi>
          </b>
          <p className="reih-unit-row-note">
            {contact.title && <bdi>{contact.title}</bdi>}
            {contact.title && languages && ' · '}
            {languages}
          </p>
          {/* Always the same dots: the card has no digit of the number to show (FR-PRJ-07). */}
          {!revealed && !refused && (
            <p className="reih-unit-row-note" aria-hidden="true">
              <Ltr>•• ••• ••••</Ltr>
            </p>
          )}
        </div>
        {!revealed && !refused && (
          <button
            type="button"
            className="reih-reveal"
            // Not disabled while it runs: a disabled button would drop the focus.
            aria-disabled={busy}
            aria-busy={busy}
            onClick={() => {
              if (busy) return;
              asked.current = true;
              onReveal();
            }}
          >
            {busy ? t('revealing') : t('reveal')}
            <span className="reih-visually-hidden">
              {' '}
              <bdi>{contact.fullName}</bdi>
            </span>
          </button>
        )}
      </div>
      {revealed && <Numbers revealed={revealed} numberRef={result} />}
      {error !== null && (
        <div
          ref={(element) => {
            result.current = element;
          }}
          tabIndex={-1}
          role="alert"
          className="reih-alert"
          data-tone="error"
        >
          <p>{errorText(error)}</p>
        </div>
      )}
    </li>
  );
}

/** FR-CNT-03: call, open WhatsApp or copy, all with the number this reveal answered. */
function Numbers({
  revealed,
  numberRef,
}: {
  revealed: RevealedContact;
  numberRef: RefObject<HTMLElement | null>;
}) {
  const t = useTranslations('project.seller');
  const [copied, setCopied] = useState<'done' | 'failed' | null>(null);
  const copy = async () => {
    setCopied(null);
    try {
      await navigator.clipboard.writeText(revealed.phone);
      setCopied('done');
    } catch {
      setCopied('failed');
    }
  };
  return (
    <div className="reih-numbers">
      <p>
        <b ref={numberRef} tabIndex={-1} className="reih-phone">
          <Ltr>{revealed.phone}</Ltr>
        </b>
      </p>
      <div className="reih-row-actions">
        <a className="reih-button-link" data-quiet="true" href={`tel:${revealed.phone}`}>
          {t('call')}
        </a>
        {/* Only when a WhatsApp number is recorded: a phone number may have none. */}
        {revealed.whatsapp && (
          <a
            className="reih-button-link"
            data-quiet="true"
            href={whatsappLink(revealed.whatsapp)}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('whatsapp')}
          </a>
        )}
        <button type="button" onClick={() => void copy()}>
          {t('copy')}
        </button>
      </div>
      {revealed.email && (
        <p>
          <a href={`mailto:${revealed.email}`}>
            <Ltr>{revealed.email}</Ltr>
          </a>
        </p>
      )}
      <p role="status" className="reih-unit-row-note">
        {copied && t(copied === 'done' ? 'copied' : 'copyFailed')}
      </p>
    </div>
  );
}
