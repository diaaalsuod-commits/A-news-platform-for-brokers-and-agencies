'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';

/**
 * An image behind a signed link (SRS 3.2), which stops working after a few minutes. A loaded image
 * keeps its link, so a newer card does not load it again. One that fails gets a fresh link once by
 * itself; a second failure shows the fallback, or a message with Retry (NFR-12). Give it the file's
 * id as its key, so another image starts again.
 */
export function SignedImage({
  url,
  alt,
  freshUrl,
  onRetry,
  fallback,
  className,
}: {
  url: string;
  alt: string;
  /** The same file's link from a card loaded now; null when the card or the file did not arrive. */
  freshUrl: () => Promise<string | null>;
  /** Retry was pressed: its button goes away, so the caller keeps the focus in the card. */
  onRetry?: () => void;
  /** Shown instead of the message with Retry (a logo's initials, a thumbnail's empty box). */
  fallback?: ReactNode;
  className?: string;
}) {
  const t = useTranslations('project.gallery');
  // attempt is in the key: the same link tried again needs a new <img> to load at all.
  const [source, setSource] = useState({ url, attempt: 0 });
  const [failed, setFailed] = useState(false);

  const tryAgain = async () => {
    setFailed(false);
    const fresh = await freshUrl();
    if (fresh) setSource((current) => ({ url: fresh, attempt: current.attempt + 1 }));
    else setFailed(true);
  };

  if (failed) {
    if (fallback !== undefined) return <>{fallback}</>;
    return (
      <div className="reih-image-failed" role="alert">
        <p>{t('failed')}</p>
        <button
          type="button"
          onClick={() => {
            onRetry?.();
            void tryAgain();
          }}
        >
          {t('retry')}
        </button>
      </div>
    );
  }
  return (
    // A plain <img>: the link is signed and private, and the API serves it from the same origin.
    <img
      key={source.attempt}
      src={source.url}
      alt={alt}
      className={className}
      onError={() => {
        if (source.attempt === 0) void tryAgain();
        else setFailed(true);
      }}
    />
  );
}
