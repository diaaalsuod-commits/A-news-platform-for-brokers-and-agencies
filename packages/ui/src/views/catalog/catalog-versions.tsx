'use client';

import type { CatalogDetail, CatalogVersion } from '@reih/contracts';
import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useErrorText } from '../../api/hooks';
import { useRefreshLists } from '../../api/lists';
import { useDates } from '../../components/dates';
import { richTags } from '../../components/text';
import { CATALOGS_PATH, useCatalogActions, useVersionPoll } from '../../hooks/use-catalogs';
import {
  failureKey,
  generationBlocked,
  hasEnded,
  isRunning,
  newestVersion,
  withPolled,
} from '../../view-models/catalog-versions-model';

export interface Generation {
  versions: CatalogVersion[];
  /** Waiting for the API's answer to Generate: the button stays disabled (no double submit). */
  starting: boolean;
  /** The newest version still runs: Generate waits for it. */
  blocked: boolean;
  error: unknown;
  /** The newest version's status, read out when it changes (polite). */
  announcement: ReactNode;
  generate: () => Promise<void>;
  retry: (versionNo: number) => Promise<void>;
  download: (versionNo: number) => Promise<void>;
  /** The version whose retry or download is waiting for the API. */
  busyVersion: number | null;
  downloadFailed: boolean;
}

/**
 * FR-CAT-05, SRS 3.3: Generate, then the newest version read every 2 seconds while it is queued or
 * generating. Reading stops when it is ready or failed, or when the builder closes; the PDF is made
 * in the background either way (leaving the page does not stop it).
 */
export function useGeneration(catalog: CatalogDetail): Generation {
  const t = useTranslations('catalogs');
  const actions = useCatalogActions();
  const refresh = useRefreshLists();
  const newest = newestVersion(catalog.versions);
  const watched = newest && isRunning(newest.status) && !newest.canRetry ? newest : null;
  const poll = useVersionPoll(catalog.id, watched);
  const versions = withPolled(catalog.versions, watched ? poll.data : undefined);
  const shown = newestVersion(versions);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [busyVersion, setBusyVersion] = useState<number | null>(null);
  const [downloadFailed, setDownloadFailed] = useState(false);
  const [announcement, setAnnouncement] = useState<ReactNode>(null);
  const lastStatus = useRef(shown?.status);

  useEffect(() => {
    const before = lastStatus.current;
    lastStatus.current = shown?.status;
    if (!shown || before === shown.status) return;
    if (hasEnded(before, shown.status)) {
      // Ready or failed: the catalog and the library are read again (download link, last status).
      void refresh(CATALOGS_PATH);
    }
    setAnnouncement(
      t.rich('versions.announce', {
        number: shown.versionNo,
        status: t(`status.${shown.status}`),
        ...richTags,
      }),
    );
  }, [shown, refresh, t]);

  return {
    versions,
    starting,
    blocked: generationBlocked(versions),
    error,
    announcement,
    busyVersion,
    downloadFailed,
    generate: async () => {
      if (starting) return;
      setStarting(true);
      setError(null);
      try {
        await actions.generate(catalog.id);
      } catch (caught) {
        setError(caught);
      } finally {
        setStarting(false);
      }
    },
    retry: async (versionNo: number) => {
      setBusyVersion(versionNo);
      setError(null);
      try {
        await actions.retry(catalog.id, versionNo);
      } catch (caught) {
        setError(caught);
      } finally {
        setBusyVersion(null);
      }
    },
    download: async (versionNo: number) => {
      setBusyVersion(versionNo);
      setDownloadFailed(false);
      try {
        await actions.download(catalog.id, versionNo);
      } catch {
        setDownloadFailed(true);
      } finally {
        setBusyVersion(null);
      }
    },
  };
}

/** The Generate PDF button of the builder's title row. */
export function GenerateButton({ generation }: { generation: Generation }) {
  const t = useTranslations('catalogs.versions');
  const { starting, blocked } = generation;
  return (
    <button
      type="button"
      className="reih-primary"
      disabled={starting || blocked}
      aria-busy={starting}
      onClick={() => void generation.generate()}
    >
      {starting ? t('starting') : t('generate')}
    </button>
  );
}

/**
 * FR-CAT-05, FR-CAT-06 (reference 10): every version, newest first, with its status and progress.
 * A failed version offers Retry; a ready one, Download; each PDF keeps the data of its time.
 */
export function VersionsPanel({ generation }: { generation: Generation }) {
  const t = useTranslations('catalogs.versions');
  const errorText = useErrorText();
  const { versions } = generation;
  return (
    <section className="reih-card reih-stack reih-catalog-versions">
      <h2>{t('title')}</h2>
      <p role="status" className="reih-visually-hidden">
        {generation.announcement}
      </p>
      {generation.error !== null && (
        <div role="alert" className="reih-alert" data-tone="error">
          {errorText(generation.error)}
        </div>
      )}
      {generation.downloadFailed && (
        <div role="alert" className="reih-alert" data-tone="error">
          {t('downloadFailed')}
        </div>
      )}
      {versions.length === 0 ? (
        <p className="reih-muted">{t('none')}</p>
      ) : (
        <ol className="reih-version-list">
          {versions.map((version) => (
            <VersionRow
              key={version.versionNo}
              version={version}
              busy={generation.busyVersion === version.versionNo}
              onRetry={() => void generation.retry(version.versionNo)}
              onDownload={() => void generation.download(version.versionNo)}
            />
          ))}
        </ol>
      )}
    </section>
  );
}

export function VersionRow({
  version,
  busy,
  onRetry,
  onDownload,
}: {
  version: CatalogVersion;
  busy: boolean;
  onRetry: () => void;
  onDownload: () => void;
}) {
  const dates = useDates();
  const t = useTranslations('catalogs');
  const tVersions = useTranslations('catalogs.versions');
  const running = isRunning(version.status);
  const lost = running && version.canRetry;
  const label = tVersions('progressLabel', { number: version.versionNo });
  const language = tVersions('language', { language: version.language });
  return (
    <li className="reih-version" data-status={version.status}>
      <div className="reih-version-head">
        <h3>
          {tVersions.rich('heading', {
            number: version.versionNo,
            status: t(`status.${version.status}`),
            ...richTags,
          })}
        </h3>
        {running && !lost && (
          <span className="reih-version-percent">
            {tVersions.rich('percent', { progress: version.progress, ...richTags })}
          </span>
        )}
        {version.status === 'ready' && (
          <button
            type="button"
            disabled={busy}
            aria-busy={busy}
            aria-label={tVersions('downloadLabel', { number: version.versionNo })}
            onClick={onDownload}
          >
            {tVersions('download')}
          </button>
        )}
        {version.canRetry && (
          <button
            type="button"
            disabled={busy}
            aria-busy={busy}
            aria-label={tVersions('retryLabel', { number: version.versionNo })}
            onClick={onRetry}
          >
            {tVersions('retry')}
          </button>
        )}
      </div>
      {running && !lost && (
        <>
          <div
            className="reih-progress"
            role="progressbar"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={version.progress}
          >
            <span style={{ inlineSize: `${version.progress}%` }} />
          </div>
          <p className="reih-hint">{tVersions('leave')}</p>
        </>
      )}
      <p className="reih-hint">
        {language}
        {' · '}
        {version.status === 'ready' && version.generatedAt
          ? tVersions.rich('generated', {
              date: dates.dateTime(version.generatedAt),
              ...richTags,
            })
          : tVersions.rich('requested', {
              date: dates.dateTime(version.requestedAt),
              ...richTags,
            })}
      </p>
      {version.status === 'failed' && (
        <p className="reih-version-error">{tVersions(`errors.${failureKey(version.errorCode)}`)}</p>
      )}
      {lost && <p className="reih-version-error">{tVersions('lost')}</p>}
    </li>
  );
}
