'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

/**
 * FR-PRJ-06: a licensed video behind a signed link. The browser fetches it piece by piece, so the
 * link can stop working while it plays (SRS 3.2): the video then gets a fresh link by itself and
 * goes on from the same second. A second failure in a row asks the user (NFR-12).
 */
export function SignedVideo({
  url,
  title,
  freshUrl,
}: {
  url: string;
  title: string;
  /** The same file's link from a card loaded now; null when the card or the file did not arrive. */
  freshUrl: () => Promise<string | null>;
}) {
  const t = useTranslations('project.documents');
  const box = useRef<HTMLDivElement>(null);
  const [source, setSource] = useState({ url, attempt: 0 });
  const [failed, setFailed] = useState(false);
  /** Where the video was, and whether it was playing, for the next link. */
  const left = useRef({ at: 0, playing: true });
  /** A link was already replaced and the video has not moved on since. */
  const replaced = useRef(false);

  const tryAgain = async () => {
    setFailed(false);
    const fresh = await freshUrl();
    if (fresh) setSource((current) => ({ url: fresh, attempt: current.attempt + 1 }));
    else setFailed(true);
  };

  return (
    <div ref={box} tabIndex={-1} className="reih-video">
      {failed ? (
        <div role="alert" className="reih-alert" data-tone="error">
          <p>{t('videoFailed')}</p>
          <button
            type="button"
            onClick={() => {
              box.current?.focus();
              void tryAgain();
            }}
          >
            {t('retry')}
          </button>
        </div>
      ) : (
        // No captions: the Data Operator uploads the film only (FR-DAT-06).
        <video
          key={source.attempt}
          src={source.url}
          aria-label={title}
          controls
          playsInline
          preload="metadata"
          onLoadedMetadata={({ currentTarget: video }) => {
            if (left.current.at > 0) video.currentTime = left.current.at;
            // The user pressed Play to get here; a browser that still refuses shows its own button.
            if (left.current.playing) video.play().catch(() => undefined);
          }}
          onPlay={() => {
            left.current.playing = true;
          }}
          onPause={({ currentTarget: video }) => {
            if (!video.error) left.current.playing = false;
          }}
          onTimeUpdate={({ currentTarget: video }) => {
            if (video.seeking || video.error) return;
            if (video.currentTime > left.current.at) replaced.current = false;
            left.current.at = video.currentTime;
          }}
          onError={() => {
            if (replaced.current) {
              replaced.current = false;
              setFailed(true);
              return;
            }
            replaced.current = true;
            void tryAgain();
          }}
        />
      )}
    </div>
  );
}
