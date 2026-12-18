import { Injectable } from '@nestjs/common';
import { BASE_CURRENCY, type CurrencyListResponse, type PageQuery } from '@reih/contracts';
import type { DatabaseReader } from '../../support/database/index.js';
import { marketDate } from '../../support/localization/index.js';
import { canonicalRate } from '../../policies/admin/rates.policy.js';
import { AdminReadRepository } from '../../repositories/admin/admin-read.repository.js';
import { CurrencyRepository } from '../../repositories/admin/currency.repository.js';

/** FR-LOC-01: the rate to convert a price with, and the date shown next to it. */
export interface LatestRate {
  /** catalog_versions.exchange_rate_id records it (FR-ADM-05, FR-CAT-06). */
  rateId: string;
  code: string;
  /** SYP per unit as a decimal string; use it with decimal.js, never as a float. */
  sypPerUnit: string;
  effectiveAt: Date;
  /** The Syria calendar day the rate applies from. */
  effectiveDate: string;
}

/** FR-ADM-05: display currencies and their exchange rates. */
@Injectable()
export class RatesReader {
  constructor(
    private readonly repository: AdminReadRepository,
    private readonly currencies: CurrencyRepository,
  ) {}

  /** FR-ACC-06: the currencies a user may choose for display. */
  async listEnabledCurrencies({ page, pageSize }: PageQuery): Promise<CurrencyListResponse> {
    const { items, total } = await this.repository.enabledCurrencies(page, pageSize);
    return { items, total, page, pageSize };
  }

  /** FR-ACC-06: true only for a currency that exists and that the Platform Admin enabled. */
  isEnabledCurrency(code: string): Promise<boolean> {
    return this.repository.isEnabledCurrency(code);
  }

  /**
   * FR-LOC-01, FR-ADM-05: the latest rate of an enabled currency, read fresh so a new rate applies
   * at once. Null for SYP (prices are stored in it), for a disabled currency and for one without a
   * rate: the caller then shows the SYP price only.
   */
  async latest(code: string, reader?: DatabaseReader): Promise<LatestRate | null> {
    const normalised = code.trim().toUpperCase();
    if (normalised === BASE_CURRENCY) return null;
    const rate = await this.currencies.latestEnabledRate(normalised, reader);
    if (!rate) return null;
    return {
      rateId: rate.id,
      code: rate.currencyCode,
      sypPerUnit: canonicalRate(rate.sypPerUnit),
      effectiveAt: rate.effectiveAt,
      effectiveDate: marketDate(rate.effectiveAt),
    };
  }
}
