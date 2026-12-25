'use client';

import { type AssistantData, BASE_CURRENCY, type Money } from '@reih/contracts';
import { useTranslations } from 'next-intl';
import { richTags } from '../../components/text';
import { Amount } from '../project/price';

/** BR-03: SYP first, with the display currency beside it. */
function MoneyLine({ min, max }: { min: Money; max?: Money }) {
  const other = max && max.syp !== min.syp ? max : undefined;
  return (
    <>
      <strong>
        <Amount currency={BASE_CURRENCY} min={min.syp} max={other?.syp} />
      </strong>
      {min.converted && (
        <span className="reih-muted">
          <Amount
            currency={min.converted.currency}
            min={min.converted.amount}
            max={other?.converted?.amount}
          />
        </span>
      )}
    </>
  );
}

/** FR-AIA-04: the figures of a general question: places side by side, projects with their card, developers. */
export function AssistantFigures({
  data,
  onProject,
}: {
  data: AssistantData;
  onProject: (project: { id: string; name: string }) => void;
}) {
  const t = useTranslations('assistantPanel');
  const count = (key: 'unitCount' | 'projectCount', value: number) =>
    t.rich(key, { count: value, ...richTags });
  return (
    <>
      {data.places.length > 0 && (
        <ul className="reih-assistant-places" aria-label={t('places')}>
          {data.places.map((place) => (
            <li key={place.id} className="reih-assistant-unit">
              <h3>
                <bdi>{place.name}</bdi>
              </h3>
              <p>{count('projectCount', place.projects)}</p>
              <p>{count('unitCount', place.units)}</p>
              {place.price && (
                <p className="reih-assistant-price">
                  <MoneyLine min={place.price.min} max={place.price.max} />
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      {data.projects.length > 0 && (
        <ul className="reih-assistant-units" aria-label={t('projects')}>
          {data.projects.map((project) => (
            <li key={project.id} className="reih-assistant-unit">
              <h3>
                <bdi>{project.name}</bdi> · <bdi>{project.district}</bdi>
              </h3>
              <p>{count('unitCount', project.units)}</p>
              {project.from && (
                <p className="reih-assistant-price">
                  <span>{t('from')}</span>
                  <MoneyLine min={project.from} />
                </p>
              )}
              <div className="reih-assistant-actions">
                <button
                  type="button"
                  onClick={() => onProject(project)}
                  aria-label={t('openProjectOf', { project: project.name })}
                >
                  {t('openProject')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {data.developers.length > 0 && (
        <ul className="reih-assistant-units" aria-label={t('developers')}>
          {data.developers.map((developer) => (
            <li key={developer.id} className="reih-assistant-unit">
              <h3>
                <bdi>{developer.name}</bdi>
              </h3>
              <p>{count('projectCount', developer.projects)}</p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
