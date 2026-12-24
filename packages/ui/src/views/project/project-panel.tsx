'use client';

import type { ProjectCard, ProjectStage } from '@reih/contracts';
import { useLocale, useTranslations } from 'next-intl';
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Link } from '../../navigation';
import { LoadState } from '../../components/shell';
import { Tabs } from '../../components/tabs';
import { QuarterText } from '../../components/dates';
import { richTags } from '../../components/text';
import { compactSyp, type DisplayPrefs } from '../../view-models/explore-model';
import { AmenitiesTab } from './amenities-tab';
import { DocumentsTab } from './documents-tab';
import { Gallery } from './gallery';
import { InformationTab } from './information-tab';
import { PlansTab } from './plans-tab';
import { FreshnessBadge, StageBadges } from './project-badges';
import { formatAmount, type OpenProject, type ProjectTab } from '../../view-models/project-model';
import { SellerSection } from './seller-section';
import { SignedImage } from './signed-image';
import { UnitsTab } from './units-tab';
import { AddToCatalogButton } from '../catalog/add-to-catalog';
import { useReveals } from '../../hooks/use-reveals';
import { useIsPhone } from '../../hooks/use-is-phone';
import { isGone, useProjectCard } from '../../hooks/use-project-card';

/** What the map or a search suggestion already knows of the project, shown until its card loads. */
export interface PanelProject {
  id: string;
  name: string;
  /** Undefined until the card has loaded, when only the name is known. */
  stage: ProjectStage | undefined;
  /** Null when there is no price, or when the map has not loaded the project yet. */
  minPriceSyp: string | null;
}

/**
 * FR-PRJ-01: the project card over the map. On a large screen it is a side panel that floats at the
 * end of the row, so opening it never moves the map. On a phone a pin opens the card at the bottom
 * of the map (reference 06b), and Open shows the whole card full screen. Close, or Esc, goes back to
 * the same map view with the focus on the project's pin (FR-MAP-02, change H).
 */
export function ProjectPanel({
  open,
  known,
  prefs,
  takeFocus,
  onChange,
  onClose,
}: {
  open: OpenProject;
  known: PanelProject | null;
  prefs: DisplayPrefs;
  /** False for a card that comes back by itself (a language switch, the tab's saved state). */
  takeFocus: boolean;
  onChange: (open: OpenProject) => void;
  onClose: () => void;
}) {
  const t = useTranslations('project');
  const phone = useIsPhone();
  const titleId = useId();
  const { card, pending, error, reload, arrivedAt } = useProjectCard(open.id, prefs);
  const gone = isGone(error);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    // Esc in a dialog opened from the card (a video) closes that dialog only.
    if ((event.target as Element).closest('dialog')) return;
    event.stopPropagation();
    onClose();
  };

  const view: CardViewProps = {
    projectId: open.id,
    card: gone ? undefined : card,
    name: card?.name ?? known?.name ?? t('label'),
    stage: card?.stage ?? known?.stage,
    titleId,
    prefs,
    tab: open.tab,
    onTab: (tab) => onChange({ ...open, tab }),
    unitId: open.unitId,
    onUnit: (unitId) => onChange({ ...open, unitId }),
    onClose,
    reload,
    arrivedAt,
    status: gone ? (
      <div role="alert" className="reih-alert" data-tone="info">
        <p>{t('gone')}</p>
      </div>
    ) : (
      // A card on screen stays there when a newer one does not arrive.
      <LoadState
        pending={pending}
        error={card ? null : error}
        onRetry={() => {
          // The Retry button goes away: the focus stays in the card, where Esc closes it.
          document.getElementById(titleId)?.focus();
          void reload();
        }}
      >
        {null}
      </LoadState>
    ),
  };

  if (phone && open.full) {
    return (
      <FullScreen key={open.id} titleId={titleId} onClose={onClose}>
        <CardView {...view} />
      </FullScreen>
    );
  }
  return (
    <aside
      key={open.id}
      className={phone ? 'reih-project-mini' : 'reih-project-panel'}
      aria-labelledby={titleId}
      onKeyDown={onKeyDown}
    >
      {phone ? (
        <MiniCard
          view={view}
          minPriceSyp={known?.minPriceSyp ?? card?.information.priceRange?.min.syp ?? null}
          takeFocus={takeFocus}
          onOpen={() => onChange({ ...open, full: true })}
        />
      ) : (
        <CardView {...view} takeFocus={takeFocus} />
      )}
    </aside>
  );
}

/** The whole card over the page on a phone: modal, so Tab stays in it and Esc closes it (NFR-14). */
function FullScreen({
  titleId,
  onClose,
  children,
}: {
  titleId: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    // showModal() focuses the first button; the name is read out first, as in the side panel.
    dialog.querySelector('h2')?.focus();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="reih-project-full"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      {children}
    </dialog>
  );
}

interface CardViewProps {
  projectId: string;
  card: ProjectCard | undefined;
  name: string;
  stage: ProjectStage | undefined;
  titleId: string;
  tab: ProjectTab;
  onTab: (tab: ProjectTab) => void;
  prefs: DisplayPrefs;
  /** The unit card open in the Units tab. */
  unitId: string | null;
  onUnit: (unitId: string | null) => void;
  onClose: () => void;
  reload: () => Promise<ProjectCard | null>;
  /** When the card arrived: the age of its signed links. */
  arrivedAt: number;
  /** Loading, the error with Retry, or "no longer available": shown while there is no card. */
  status: ReactNode;
  takeFocus?: boolean;
}

/** The card's name; a card the user just opened takes the focus there, so it is read out. */
function Title({ id, name, takeFocus = false }: { id: string; name: string; takeFocus?: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (takeFocus) ref.current?.focus();
  }, [takeFocus]);
  return (
    <h2 id={id} ref={ref} tabIndex={-1}>
      <bdi>{name}</bdi>
    </h2>
  );
}

function CloseButton({ onClose }: { onClose: () => void }) {
  const t = useTranslations('explore.panel');
  return (
    <button type="button" className="reih-panel-close" aria-label={t('close')} onClick={onClose}>
      <span aria-hidden="true">✕</span>
    </button>
  );
}

/** The gallery, the header, the six tabs and the actions (references 05 and 06). */
function CardView({
  projectId,
  card,
  name,
  stage,
  titleId,
  tab,
  onTab,
  prefs,
  unitId,
  onUnit,
  onClose,
  reload,
  arrivedAt,
  status,
  takeFocus,
}: CardViewProps) {
  const t = useTranslations('project');
  const locale = useLocale();
  const body = useRef<HTMLDivElement>(null);
  const freshImage = useCallback(
    async (id: string) => (await reload())?.gallery.find((image) => image.id === id)?.url ?? null,
    [reload],
  );
  const loaded = card !== undefined;
  // Kept while the card is open, over a change of tab; gone with it (FR-CNT-01).
  const reveals = useReveals(projectId);
  const [contactRequest, setContactRequest] = useState(0);
  const [openGroups, setOpenGroups] = useState<string[]>([]);

  // A tab that comes back selected can be past the edge of the row.
  useEffect(() => {
    body.current
      ?.querySelector('[role="tab"][aria-selected="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [loaded]);

  return (
    <>
      <div className="reih-card-scroll" ref={body}>
        {card ? (
          <Gallery images={card.gallery} freshUrl={freshImage}>
            <CloseButton onClose={onClose} />
          </Gallery>
        ) : (
          <div className="reih-gallery" data-empty="true">
            <CloseButton onClose={onClose} />
          </div>
        )}
        <header className="reih-card-head">
          <Title id={titleId} name={name} takeFocus={takeFocus} />
          {card && (
            <p className="reih-card-place">
              <bdi>{card.developer.name}</bdi> · <bdi>{card.district.name}</bdi>
            </p>
          )}
          {stage && (
            <div className="reih-card-badges">
              <StageBadges stage={stage} expectedLaunchDate={card?.expectedLaunchDate} />
              {card && <FreshnessBadge verification={card.verification} />}
            </div>
          )}
          {card?.description && <Description text={card.description} />}
        </header>
        {card ? (
          <Tabs
            label={t('tabs.label')}
            selected={tab}
            onSelect={(next) => {
              setContactRequest(0);
              onTab(next as ProjectTab);
            }}
            tabs={[
              {
                id: 'information',
                label: t('tabs.information'),
                content: <InformationTab card={card} />,
              },
              {
                id: 'units',
                label: (
                  // One box: the tab is a flex row, which would set the number apart.
                  <span>
                    {t.rich('tabs.units', {
                      count: formatAmount(String(card.information.availableUnits), locale),
                      ...richTags,
                    })}
                  </span>
                ),
                content: (
                  <UnitsTab
                    card={card}
                    prefs={prefs}
                    open={openGroups}
                    onOpen={setOpenGroups}
                    unitId={unitId}
                    onUnit={onUnit}
                    onContact={() => {
                      setContactRequest((count) => count + 1);
                      onTab('seller');
                    }}
                  />
                ),
              },
              {
                id: 'amenities',
                label: t('tabs.amenities'),
                content: <AmenitiesTab groups={card.amenityGroups} />,
              },
              {
                id: 'plans',
                label: t('tabs.plans'),
                content: (
                  <PlansTab
                    plans={card.paymentPlans}
                    handover={
                      card.information.actualHandoverDate ? null : card.information.expectedHandover
                    }
                  />
                ),
              },
              {
                id: 'documents',
                label: t('tabs.documents'),
                content: (
                  <DocumentsTab documents={card.documents} arrivedAt={arrivedAt} reload={reload} />
                ),
              },
              {
                id: 'seller',
                label: t('tabs.seller'),
                content: (
                  <SellerSection
                    seller={card.seller}
                    reveals={reveals}
                    reload={reload}
                    focusRequest={contactRequest}
                  />
                ),
              },
            ]}
          />
        ) : (
          <div className="reih-card-status">{status}</div>
        )}
      </div>
      {card && (
        <footer className="reih-card-foot">
          <div className="reih-card-actions">
            {/* FR-PRJ-08: adds the project to the catalog the broker chooses. */}
            <AddToCatalogButton
              projectId={card.id}
              label={{ kind: 'project', name: card.name }}
              detail={
                <>
                  <bdi>{card.developer.name}</bdi> · <bdi>{card.district.name}</bdi>
                </>
              }
            />
            <Link
              href={`/projects/${card.id}/units`}
              className="reih-button-link"
              data-quiet="true"
            >
              {t('units.fullList')}
            </Link>
          </div>
        </footer>
      )}
    </>
  );
}

/** FR-PRJ-01: three lines of the description, and "Show more" only when there is more. */
function Description({ text }: { text: string }) {
  const t = useTranslations('project');
  const id = useId();
  const ref = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [cut, setCut] = useState(false);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || expanded) return;
    const measure = () => setCut(element.scrollHeight > element.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [text, expanded]);

  return (
    <div className="reih-card-description">
      <p id={id} ref={ref} dir="auto" data-expanded={expanded}>
        {text}
      </p>
      {(cut || expanded) && (
        <button
          type="button"
          className="reih-link-button"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? t('showLess') : t('showMore')}
        </button>
      )}
    </div>
  );
}

/** NFR-07, reference 06b: the selected project at the bottom of the phone's map. */
function MiniCard({
  view: { card, name, stage, titleId, status, reload, onClose },
  minPriceSyp,
  takeFocus,
  onOpen,
}: {
  view: CardViewProps;
  minPriceSyp: string | null;
  takeFocus: boolean;
  onOpen: () => void;
}) {
  const t = useTranslations('project');
  const tPanel = useTranslations('explore.panel');
  const image = card?.gallery[0];
  const handover = card?.information.expectedHandover;
  const noThumb = <span className="reih-card-thumb" />;
  return (
    <>
      <div className="reih-mini-row">
        {image ? (
          <SignedImage
            key={image.id}
            className="reih-card-thumb"
            url={image.url}
            // The name is beside it.
            alt=""
            fallback={noThumb}
            freshUrl={async () =>
              (await reload())?.gallery.find((item) => item.id === image.id)?.url ?? null
            }
          />
        ) : (
          noThumb
        )}
        <div className="reih-mini-text">
          <Title id={titleId} name={name} takeFocus={takeFocus} />
          {card && (
            <p className="reih-card-place">
              <bdi>{card.district.name}</bdi>
              {handover && (
                <>
                  {' · '}
                  <QuarterText value={handover} />
                </>
              )}
            </p>
          )}
          {stage === 'upcoming' && (
            <p className="reih-card-badges">
              <StageBadges stage={stage} expectedLaunchDate={card?.expectedLaunchDate} />
            </p>
          )}
          {minPriceSyp ? (
            <p className="reih-mini-price">
              {tPanel.rich('from', {
                price: compactSyp(minPriceSyp) ?? minPriceSyp,
                ...richTags,
              })}
            </p>
          ) : (
            card && <p className="reih-mini-price">{tPanel('noPrice')}</p>
          )}
        </div>
        <CloseButton onClose={onClose} />
      </div>
      {card ? (
        <button type="button" className="reih-primary" onClick={onOpen}>
          {t('open')}
        </button>
      ) : (
        status
      )}
    </>
  );
}
