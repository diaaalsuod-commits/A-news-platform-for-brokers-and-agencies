'use client';

import type { CardImage } from '@reih/contracts';
import { useTranslations } from 'next-intl';
import { type ReactNode, useRef, useState } from 'react';
import { Ltr } from '../../components/text';
import { SignedImage } from './signed-image';

/**
 * FR-PRJ-01, BR-14: the project's licensed images, one at a time, with Previous and Next and the
 * position (reference 05: "1 / 8"). Nothing plays by itself. children float over it (Close).
 */
export function Gallery({
  images,
  freshUrl,
  children,
}: {
  images: readonly CardImage[];
  freshUrl: (imageId: string) => Promise<string | null>;
  children?: ReactNode;
}) {
  const t = useTranslations('project.gallery');
  const group = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState(0);
  const count = images.length;
  const index = Math.min(position, Math.max(0, count - 1));
  const image = images[index];
  const step = (by: 1 | -1) => setPosition((index + by + count) % count);

  return (
    <div ref={group} className="reih-gallery" role="group" aria-label={t('label')} tabIndex={-1}>
      {image ? (
        <SignedImage
          key={image.id}
          url={image.url}
          alt={image.title}
          freshUrl={() => freshUrl(image.id)}
          onRetry={() => group.current?.focus()}
        />
      ) : (
        <p>{t('none')}</p>
      )}
      {children}
      {count > 1 && (
        <>
          <button
            type="button"
            className="reih-gallery-step"
            data-step="previous"
            aria-label={t('previous')}
            onClick={() => step(-1)}
          >
            <span aria-hidden="true">‹</span>
          </button>
          <button
            type="button"
            className="reih-gallery-step"
            data-step="next"
            aria-label={t('next')}
            onClick={() => step(1)}
          >
            <span aria-hidden="true">›</span>
          </button>
          <p className="reih-gallery-count" aria-live="polite">
            <span aria-hidden="true">
              <Ltr>{`${index + 1} / ${count}`}</Ltr>
            </span>
            <span className="reih-visually-hidden">
              {t('position', { index: index + 1, count })}
            </span>
          </p>
        </>
      )}
    </div>
  );
}
