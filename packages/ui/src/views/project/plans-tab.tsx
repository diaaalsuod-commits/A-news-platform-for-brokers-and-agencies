'use client';

import type { ProjectCard } from '@reih/contracts';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { QuarterText } from '../../components/dates';
import { Ltr } from '../../components/text';
import { MilestoneTiming } from '../../components/milestone-timing';
import { formatPercent, plansTotal } from '../../view-models/project-model';

/**
 * FR-PRJ-05 (reference 06): one payment plan at a time as a table of milestones, the default plan
 * first, and a switch when there is more than one. Every plan shown adds up to 100% (BR-02).
 */
export function PlansTab({
  plans,
  handover,
}: {
  plans: ProjectCard['paymentPlans'];
  /** The expected quarter beside "On handover"; null once the project was handed over. */
  handover: { quarter: number; year: number } | null;
}) {
  const t = useTranslations('project.plans');
  const selectId = useId();
  const [chosen, setChosen] = useState<string | null>(null);
  const plan = plans.find((item) => item.id === chosen) ?? plans[0];
  if (!plan) {
    return (
      <p role="status" className="reih-muted">
        {t('empty')}
      </p>
    );
  }
  return (
    <div className="reih-plans">
      <div className="reih-plan-head">
        <h3>
          <bdi>{plan.name}</bdi>{' '}
          {plan.isDefault && (
            <span className="reih-badge" data-tone="success">
              {t('default')}
            </span>
          )}
        </h3>
        {plans.length > 1 && (
          <div className="reih-field">
            <label htmlFor={selectId} className="reih-visually-hidden">
              {t('switch')}
            </label>
            <select
              id={selectId}
              value={plan.id}
              onChange={(event) => setChosen(event.target.value)}
            >
              {plans.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.isDefault ? t('defaultOption', { name: item.name }) : item.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      <table className="reih-plan">
        <caption className="reih-visually-hidden">{t('caption', { name: plan.name })}</caption>
        <thead>
          <tr>
            <th scope="col">{t('milestone')}</th>
            <th scope="col">
              <span aria-hidden="true">%</span>
              <span className="reih-visually-hidden">{t('percentage')}</span>
            </th>
            <th scope="col">{t('when')}</th>
          </tr>
        </thead>
        <tbody>
          {plan.milestones.map((milestone) => (
            <tr key={milestone.seq}>
              <td>
                <bdi>{milestone.label}</bdi>
              </td>
              <td>
                <Ltr>{formatPercent(milestone.percentage)}</Ltr>
              </td>
              <td>
                <MilestoneTiming milestone={milestone} />
                {milestone.timing === 'on_handover' && handover && (
                  <>
                    {' · '}
                    <QuarterText value={handover} />
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">{t('total')}</th>
            <td>
              <Ltr>{formatPercent(plansTotal(plan.milestones))}</Ltr>
            </td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
