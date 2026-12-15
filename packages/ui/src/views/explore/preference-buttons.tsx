'use client';

import {
  type AreaUnit,
  currencyListResponseSchema,
  type MeResponse,
  meResponseSchema,
} from '@reih/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { ME_QUERY_KEY, useApi, useErrorText } from '../../api/hooks';
import { localName } from '../../utils/names';
import { Popover } from '../../components/popover';
import { useCurrencyLabel } from './filter-bar';

/**
 * FR-ACC-06, FR-LOC-01, FR-LOC-02: the display currency and the area unit in the top bar
 * (reference 05), saved with PATCH /me/preferences. A changed currency clears the price filter and
 * a changed unit the size filter, as their values were typed in the old one (answer 8).
 */
export function PreferenceButtons({
  me,
  onCurrencyChanged,
  onAreaUnitChanged,
}: {
  me: MeResponse;
  /** The map clears the filter typed in the old currency or unit; the units list has none. */
  onCurrencyChanged?: () => void;
  onAreaUnitChanged?: () => void;
}) {
  const t = useTranslations('explore.prefs');
  const tUnits = useTranslations('units');
  const locale = useLocale();
  const api = useApi();
  const queryClient = useQueryClient();
  const errorText = useErrorText();
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const { currency, areaUnit } = me.preferences;
  const currencyLabel = useCurrencyLabel(currency);
  const currencies = useQuery({
    // The same key as the profile screen, so the two share the list.
    queryKey: ['currencies'],
    queryFn: () => api.get('/currencies?pageSize=100', { schema: currencyListResponseSchema }),
    enabled: open,
  });

  /**
   * Saves one preference. `before` runs once the server has accepted it and before the new value
   * reaches the page, so no request goes out with a price typed in the old currency.
   */
  const save = async (body: { currency: string } | { areaUnit: AreaUnit }, before?: () => void) => {
    setPending(true);
    setError(null);
    try {
      const next = await api.patch<MeResponse>('/me/preferences', {
        body,
        schema: meResponseSchema,
      });
      before?.();
      queryClient.setQueryData(ME_QUERY_KEY, next);
      return true;
    } catch (caught) {
      setError(caught);
      return false;
    } finally {
      setPending(false);
    }
  };

  const otherUnit: AreaUnit = areaUnit === 'sqm' ? 'sqft' : 'sqm';

  return (
    <div className="reih-prefs" role="group" aria-label={t('label')}>
      <span className="reih-chip-wrap">
        <button
          ref={anchor}
          type="button"
          className="reih-pref-button"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={t('currencyButton', { currency: currencyLabel })}
          disabled={pending}
          onClick={() => setOpen(!open)}
        >
          {currencyLabel}
        </button>
        <Popover
          open={open}
          onClose={() => setOpen(false)}
          anchor={anchor}
          label={t('currencyTitle')}
          className="reih-popover-narrow"
        >
          <h2 className="reih-popover-title">{t('currencyTitle')}</h2>
          {currencies.isPending ? (
            <p role="status" className="reih-muted">
              {t('loading')}
            </p>
          ) : currencies.isError ? (
            <div role="alert" className="reih-alert" data-tone="error">
              <p>{errorText(currencies.error)}</p>
              <button type="button" onClick={() => void currencies.refetch()}>
                {t('retry')}
              </button>
            </div>
          ) : (
            <ul className="reih-pref-list">
              {currencies.data.items.map((item) => (
                <li key={item.code}>
                  <button
                    type="button"
                    aria-pressed={item.code === currency}
                    disabled={pending}
                    onClick={() => {
                      if (item.code === currency) {
                        setOpen(false);
                        return;
                      }
                      void save({ currency: item.code }, onCurrencyChanged).then((saved) => {
                        if (saved) setOpen(false);
                      });
                    }}
                  >
                    <bdi dir="ltr">{item.code}</bdi>{' '}
                    <span className="reih-muted">{localName(item, locale)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Popover>
      </span>
      <button
        type="button"
        className="reih-pref-button"
        aria-label={t('areaButton', { unit: tUnits(areaUnit), other: tUnits(otherUnit) })}
        disabled={pending}
        onClick={() => {
          void save({ areaUnit: otherUnit }, onAreaUnitChanged);
        }}
      >
        {tUnits(areaUnit)}
      </button>
      {error !== null && (
        <span role="alert" className="reih-inline-error">
          {errorText(error)}
        </span>
      )}
    </div>
  );
}
