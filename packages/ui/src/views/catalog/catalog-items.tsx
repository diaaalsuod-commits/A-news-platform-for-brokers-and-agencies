'use client';

import type {
  AreaUnit,
  CatalogProjectItem,
  CatalogUnitItem,
  NoteVisibility,
  UpdateCatalogItemRequest,
} from '@reih/contracts';
import { useTranslations } from 'next-intl';
import { type DragEvent, type ReactNode, useId, useState } from 'react';
import { SelectField } from '../../components/forms';
import { richTags } from '../../components/text';
import { handoverText } from '../../view-models/project-model';
import { dropPlace, type MoveDirection, moveLimits } from '../../view-models/catalog-order-model';
import { StageBadges } from '../project/project-badges';
import { UnitArea, UnitPrice, UnitStatusBadge } from '../project/unit-parts';
import { userTags } from './parts';

/** The item being dragged and the level it belongs to (null: the projects; else a project item). */
export interface Dragging {
  level: string | null;
  itemId: string;
}

/** What one level of the list needs to be reordered by buttons and by drag and drop. */
export interface LevelOrder {
  level: string | null;
  ids: readonly string[];
  dragging: Dragging | null;
  onDragStart: (dragging: Dragging) => void;
  onDragEnd: () => void;
  onMove: (itemId: string, direction: MoveDirection) => void;
  onDrop: (dragged: string, target: string, place: 'before' | 'after') => void;
}

export interface ItemCallbacks {
  /** Saves a change of one item (plan, note); resolves once saved. */
  onUpdate: (itemId: string, body: UpdateCatalogItemRequest, saved: ReactNode) => Promise<void>;
  onRemove: (itemId: string, name: string) => void;
}

const MOVE_ATTRIBUTE = 'data-move';

/** The selector of an item's up or down button: the focus goes back there after a move. */
export const moveButtonSelector = (itemId: string, direction: MoveDirection) =>
  `[${MOVE_ATTRIBUTE}="${itemId}:${direction}"]`;

/** The drag handle and the up and down buttons of one item (FR-CAT-02, NFR-14, plan Q14). */
function MoveControls({
  order,
  itemId,
  upLabel,
  downLabel,
  container,
}: {
  order: LevelOrder;
  itemId: string;
  upLabel: string;
  downLabel: string;
  /** The element dragged: its picture follows the pointer. */
  container: () => HTMLElement | null;
}) {
  const t = useTranslations('catalogs.builder');
  const limits = moveLimits(order.ids, itemId);
  return (
    <span className="reih-move">
      {/* The pointer way only; the buttons beside it are the keyboard way. */}
      <span
        className="reih-drag-handle"
        draggable
        aria-hidden="true"
        title={t('dragHandle')}
        data-drag={itemId}
        onDragStart={(event: DragEvent) => {
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/plain', itemId);
          const box = container();
          if (box) event.dataTransfer.setDragImage(box, 16, 16);
          order.onDragStart({ level: order.level, itemId });
        }}
        onDragEnd={order.onDragEnd}
      >
        ⠿
      </span>
      {(['up', 'down'] as const).map((direction) => {
        const can = limits[direction];
        return (
          <button
            key={direction}
            type="button"
            className="reih-icon-button"
            {...{ [MOVE_ATTRIBUTE]: `${itemId}:${direction}` }}
            aria-label={direction === 'up' ? upLabel : downLabel}
            // At the edge the button stays in the Tab order and keeps the focus after a move.
            aria-disabled={can ? undefined : 'true'}
            onClick={() => {
              if (can) order.onMove(itemId, direction);
            }}
          >
            <span aria-hidden="true">{direction === 'up' ? '↑' : '↓'}</span>
          </button>
        );
      })}
    </span>
  );
}

/** Drop-target handlers of one item: only an item of the same level may be dropped there. */
function dropTarget(order: LevelOrder, itemId: string) {
  const sameLevel = () =>
    order.dragging !== null &&
    order.dragging.level === order.level &&
    order.dragging.itemId !== itemId;
  return {
    onDragOver: (event: DragEvent<HTMLElement>) => {
      if (!sameLevel()) return;
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = 'move';
    },
    onDrop: (event: DragEvent<HTMLElement>) => {
      if (!sameLevel() || !order.dragging) return;
      event.preventDefault();
      event.stopPropagation();
      const box = event.currentTarget.getBoundingClientRect();
      order.onDrop(order.dragging.itemId, itemId, dropPlace(event.clientY, box.top, box.height));
      order.onDragEnd();
    },
  };
}

/**
 * FR-CAT-01, FR-CAT-02, FR-CAT-04 (reference 10): one project of the catalog with its units, its
 * payment plan and its note. A project that is no longer published is marked and left out of new
 * versions; an upcoming one carries Preliminary and its expected launch date (BR-06, FR-PRJ-09).
 */
export function ProjectItem({
  catalogId,
  item,
  position,
  areaUnit,
  order,
  unitOrder,
  units,
  callbacks,
}: {
  catalogId: string;
  item: CatalogProjectItem;
  position: number;
  areaUnit: AreaUnit;
  order: LevelOrder;
  unitOrder: LevelOrder;
  /** The units in the order shown. */
  units: CatalogUnitItem[];
  callbacks: ItemCallbacks;
}) {
  const t = useTranslations('catalogs.builder');
  const headingId = useId();
  const sectionId = `catalog-item-${item.itemId}`;
  const details = item.details;
  const place = details
    ? [details.developer, details.community]
        .filter(Boolean)
        .map((part) => <bdi key={part}>{part}</bdi>)
    : [];
  return (
    <section
      id={sectionId}
      className="reih-catalog-item"
      data-orphaned={item.orphaned ? 'true' : undefined}
      data-dragging={order.dragging?.itemId === item.itemId ? 'true' : undefined}
      aria-labelledby={headingId}
      {...dropTarget(order, item.itemId)}
    >
      <div className="reih-catalog-item-head">
        {!item.orphaned && (
          <MoveControls
            order={order}
            itemId={item.itemId}
            upLabel={t('moveUp', { name: item.name })}
            downLabel={t('moveDown', { name: item.name })}
            container={() => document.getElementById(sectionId)}
          />
        )}
        <div className="reih-catalog-item-title">
          <h3 id={headingId}>{t.rich('position', { position, name: item.name, ...userTags })}</h3>
          {details && (
            <p className="reih-muted reih-small">
              {place.flatMap((part, index) => (index === 0 ? [part] : [' · ', part]))}
              {details.expectedHandover && (
                <>
                  {' · '}
                  {t.rich('handover', {
                    quarter: handoverText(details.expectedHandover),
                    ...richTags,
                  })}
                </>
              )}
            </p>
          )}
          {details?.isPreliminary && (
            <p className="reih-card-badges">
              <StageBadges stage={details.stage} expectedLaunchDate={details.expectedLaunchDate} />
            </p>
          )}
        </div>
        <button
          type="button"
          className={item.orphaned ? undefined : 'reih-icon-button'}
          aria-label={t('remove', { name: item.name })}
          onClick={() => callbacks.onRemove(item.itemId, item.name)}
        >
          {item.orphaned ? t('removeText') : <span aria-hidden="true">✕</span>}
        </button>
      </div>
      {item.orphaned ? (
        <div className="reih-alert" data-tone="info" role="note">
          {t('orphaned')}
        </div>
      ) : (
        <div className="reih-catalog-item-body">
          {units.length > 0 && (
            <ul className="reih-catalog-units">
              {units.map((unit) => (
                <UnitItem
                  key={unit.itemId}
                  catalogId={catalogId}
                  unit={unit}
                  areaUnit={areaUnit}
                  order={unitOrder}
                  callbacks={callbacks}
                />
              ))}
            </ul>
          )}
          <div className="reih-form-grid">
            <PlanPicker item={item} callbacks={callbacks} />
            <NoteEditor
              itemId={item.itemId}
              name={item.name}
              note={item.note}
              visibility={item.noteVisibility}
              callbacks={callbacks}
            />
          </div>
        </div>
      )}
    </section>
  );
}

function UnitItem({
  catalogId,
  unit,
  areaUnit,
  order,
  callbacks,
}: {
  catalogId: string;
  unit: CatalogUnitItem;
  areaUnit: AreaUnit;
  order: LevelOrder;
  callbacks: ItemCallbacks;
}) {
  const t = useTranslations('catalogs.builder');
  const [noteOpen, setNoteOpen] = useState(unit.note !== null);
  const rowId = `catalog-unit-${catalogId}-${unit.itemId}`;
  const name = t('unitName', { number: unit.unitNumber });
  const details = unit.details;
  return (
    <li
      id={rowId}
      className="reih-catalog-unit"
      data-dragging={order.dragging?.itemId === unit.itemId ? 'true' : undefined}
      {...dropTarget(order, unit.itemId)}
    >
      <div className="reih-catalog-unit-row">
        <MoveControls
          order={order}
          itemId={unit.itemId}
          upLabel={t('moveUnitUp', { number: unit.unitNumber })}
          downLabel={t('moveUnitDown', { number: unit.unitNumber })}
          container={() => document.getElementById(rowId)}
        />
        <span className="reih-catalog-unit-text">
          {t.rich('unit', { number: unit.unitNumber, ...richTags })}
          {details && (
            <>
              {' · '}
              <bdi>{details.layout}</bdi>
              {' · '}
              <UnitArea size={details.size} areaUnit={areaUnit} />
              {details.view && (
                <>
                  {' · '}
                  <bdi>{details.view}</bdi>
                </>
              )}
            </>
          )}
        </span>
        {details && details.status !== 'available' && <UnitStatusBadge status={details.status} />}
        {details && (
          <b className="reih-catalog-unit-price">
            <UnitPrice price={details.price} />
          </b>
        )}
        <button
          type="button"
          className="reih-icon-button"
          aria-expanded={noteOpen}
          aria-label={t('note.addLabel', { number: unit.unitNumber })}
          onClick={() => setNoteOpen((open) => !open)}
        >
          <span aria-hidden="true">✎</span>
        </button>
        <button
          type="button"
          className="reih-icon-button"
          aria-label={t('removeUnit', { number: unit.unitNumber })}
          onClick={() => callbacks.onRemove(unit.itemId, name)}
        >
          <span aria-hidden="true">✕</span>
        </button>
      </div>
      {noteOpen && (
        <NoteEditor
          itemId={unit.itemId}
          name={name}
          note={unit.note}
          visibility={unit.noteVisibility}
          callbacks={callbacks}
        />
      )}
    </li>
  );
}

/** FR-CAT-02: the plan the PDF shows for this project; the project's default unless chosen. */
function PlanPicker({ item, callbacks }: { item: CatalogProjectItem; callbacks: ItemCallbacks }) {
  const t = useTranslations('catalogs.builder');
  const [pending, setPending] = useState(false);
  const plans = item.details?.paymentPlans ?? [];
  if (plans.length === 0) {
    return <p className="reih-muted reih-small">{t('noPlans')}</p>;
  }
  const fallback = plans.find((plan) => plan.isDefault);
  return (
    <SelectField
      label={t('plan')}
      value={item.paymentPlanId ?? ''}
      disabled={pending}
      onChange={(event) => {
        setPending(true);
        void callbacks
          .onUpdate(item.itemId, { paymentPlanId: event.target.value || null }, t('planSaved'))
          .finally(() => setPending(false));
      }}
    >
      <option value="">
        {fallback ? t('planDefault', { name: fallback.name }) : t('planProjectDefault')}
      </option>
      {plans
        .filter((plan) => !plan.isDefault)
        .map((plan) => (
          <option key={plan.id} value={plan.id}>
            {plan.name}
          </option>
        ))}
    </SelectField>
  );
}

/**
 * FR-CAT-02: a note marked for the client or internal. An internal note is shown in the amber note
 * colours and never enters the PDF (the API leaves it out of the snapshot).
 */
export function NoteEditor({
  itemId,
  name,
  note,
  visibility,
  callbacks,
}: {
  itemId: string;
  name: string;
  note: string | null;
  visibility: NoteVisibility;
  callbacks: ItemCallbacks;
}) {
  const t = useTranslations('catalogs.builder.note');
  const id = useId();
  const [text, setText] = useState(note ?? '');
  const [shownFor, setShownFor] = useState<NoteVisibility>(visibility);
  const [pending, setPending] = useState(false);
  const internal = shownFor === 'internal';
  return (
    <div className="reih-note" data-internal={internal ? 'true' : undefined}>
      <div className="reih-field">
        <label htmlFor={id}>{t('label', { name })}</label>
        <textarea
          id={id}
          rows={2}
          maxLength={1000}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </div>
      <fieldset className="reih-note-for">
        <legend className="reih-visually-hidden">{t('for')}</legend>
        {(['client', 'internal'] as const).map((value) => (
          <label key={value} className="reih-check">
            <input
              type="radio"
              name={`${id}-for`}
              value={value}
              checked={shownFor === value}
              onChange={() => setShownFor(value)}
            />
            {t(value)}
          </label>
        ))}
        <button
          type="button"
          disabled={pending}
          aria-busy={pending}
          onClick={() => {
            setPending(true);
            void callbacks
              .onUpdate(
                itemId,
                { note: text.trim() === '' ? null : text.trim(), noteVisibility: shownFor },
                t('saved'),
              )
              .finally(() => setPending(false));
          }}
        >
          {pending ? t('working') : t('save')}
        </button>
      </fieldset>
    </div>
  );
}
