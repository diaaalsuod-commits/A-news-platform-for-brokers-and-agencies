'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

/**
 * An image the API serves behind the session (a profile photo, a logo), which can fail to load as any
 * other request can (NFR-12). img goes on a plain <img>; retry loads the same address again.
 */
export function useRetryImage(src: string | null) {
  // The attempt is in the key: the same address tried again needs a new <img> to load at all.
  const [state, setState] = useState({ src, attempt: 0, failed: false });
  // A new photo or logo has a new address and starts again.
  const current = state.src === src ? state : { src, attempt: 0, failed: false };
  return {
    failed: current.failed,
    retry: () => setState({ src, attempt: current.attempt + 1, failed: false }),
    imageKey: `${src}#${current.attempt}`,
    onError: () => setState({ ...current, failed: true }),
  };
}

/** Says that an image did not load, with Retry. */
export function ImageFailed({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations('project.gallery');
  return (
    <div className="reih-image-failed" role="alert">
      <p>{t('failed')}</p>
      <button type="button" onClick={onRetry}>
        {t('retry')}
      </button>
    </div>
  );
}

/** One such image, or the message with Retry in its place. */
export function StoredImage({
  src,
  alt,
  className,
  width,
  height,
}: {
  src: string;
  alt: string;
  className?: string;
  width?: number;
  height?: number;
}) {
  const image = useRetryImage(src);
  const box = useRef<HTMLDivElement>(null);
  return (
    <div ref={box} tabIndex={-1} className="reih-stored-image">
      {image.failed ? (
        <ImageFailed
          onRetry={() => {
            // The button goes away with the message: the focus stays here.
            box.current?.focus();
            image.retry();
          }}
        />
      ) : (
        // A plain <img>: the API serves it behind the session, from the same origin.
        <img
          key={image.imageKey}
          src={src}
          alt={alt}
          className={className}
          width={width}
          height={height}
          onError={image.onError}
        />
      )}
    </div>
  );
}
