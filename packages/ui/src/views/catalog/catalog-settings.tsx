'use client';

import {
  type AreaUnit,
  areaUnitValues,
  type CatalogSettings,
  currencyListResponseSchema,
  type LangCode,
  langCodeValues,
  type UpdateCatalogRequest,
} from '@reih/contracts';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useApi } from '../../api/hooks';
import { CheckboxField, SelectField } from '../../components/forms';

const SHOWN = [
  ['showPrices', 'prices'],
  ['showPaymentPlans', 'paymentPlans'],
  ['showAmenities', 'amenities'],
  ['showDeveloper', 'developer'],
  ['showBrokerContact', 'brokerContact'],
] as const;

/**
 * FR-CAT-03 (reference 10): the language, currency and area unit of the PDF and the sections it
 * shows. Each change is saved at once; it applies to the next version, never to a PDF already made
 * (BR-11). The theme (FR-CAT-09) is a Should item of Phase 9.
 */
export function CatalogSettingsPanel({
  settings,
  onSave,
}: {
  settings: CatalogSettings;
  /** Saves one change; rejects when the API refuses it. */
  onSave: (change: UpdateCatalogRequest) => Promise<void>;
}) {
  const t = useTranslations('catalogs.settings');
  const tCommon = useTranslations('common');
  const tUnits = useTranslations('units');
  const api = useApi();
  const [draft, setDraft] = useState(settings);
  const [pending, setPending] = useState(false);
  // The saved settings win when they change (after a save, or a reload).
  useEffect(() => setDraft(settings), [settings]);
  const currencies = useQuery({
    // The same key as the profile screen and the map's currency button: they share the list.
    queryKey: ['currencies'],
    queryFn: () => api.get('/currencies?pageSize=100', { schema: currencyListResponseSchema }),
  });
  const codes = currencies.data?.items.map((item) => item.code) ?? [];
  if (!codes.includes(draft.currency)) codes.unshift(draft.currency);

  const save = (change: UpdateCatalogRequest) => {
    setDraft((current) => ({ ...current, ...change }) as CatalogSettings);
    setPending(true);
    void onSave(change)
      .catch(() => setDraft(settings))
      .finally(() => setPending(false));
  };

  return (
    <section className="reih-card reih-stack reih-catalog-settings" aria-busy={pending}>
      <h2>{t('title')}</h2>
      <div className="reih-form-grid" data-columns="3">
        <SelectField
          label={t('language')}
          value={draft.language}
          disabled={pending}
          onChange={(event) => save({ language: event.target.value as LangCode })}
        >
          {langCodeValues.map((code) => (
            <option key={code} value={code} lang={code}>
              {tCommon(`languageName.${code}`)}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={t('currency')}
          value={draft.currency}
          disabled={pending}
          onChange={(event) => save({ currency: event.target.value })}
        >
          {codes.map((code) => (
            <option key={code} value={code}>
              {code}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={t('areaUnit')}
          value={draft.areaUnit}
          disabled={pending}
          onChange={(event) => save({ areaUnit: event.target.value as AreaUnit })}
        >
          {areaUnitValues.map((unit) => (
            <option key={unit} value={unit}>
              {tUnits(unit)}
            </option>
          ))}
        </SelectField>
      </div>
      <fieldset className="reih-plain-fieldset reih-catalog-shown">
        <legend>{t('show')}</legend>
        {SHOWN.map(([field, label]) => (
          <CheckboxField
            key={field}
            label={t(label)}
            checked={draft[field]}
            disabled={pending}
            onChange={(event) => save({ [field]: event.target.checked })}
          />
        ))}
      </fieldset>
    </section>
  );
}
