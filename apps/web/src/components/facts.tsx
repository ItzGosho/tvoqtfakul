// Малки парчета за факти с източник: да/не/няма данни, такса, продължителност.
import type { ReactNode } from 'react';
import type { AmenitySummary, DirectionProfile } from '../lib/types';
import { toPoints } from '../lib/text';
import { Check, X, AlertCircle } from './icons';
import { Source } from './ui';

export function YesNo({ value }: { value: boolean | null | undefined }) {
  if (value === true)
    return (
      <span className="fact yes">
        <Check size={15} />
        Да
      </span>
    );
  if (value === false)
    return (
      <span className="fact no">
        <X size={15} />
        Не
      </span>
    );
  return (
    <span className="fact unknown">
      <AlertCircle size={15} />
      Няма данни
    </span>
  );
}

const money = (v: number | null | undefined, cur?: string | null) =>
  v == null ? null : `${v.toLocaleString('bg-BG')} ${cur === 'EUR' || !cur ? '€' : cur}`;

export function Fee({ fee }: { fee: AmenitySummary['fee'] }) {
  if (!fee)
    return (
      <span className="fact unknown">
        <AlertCircle size={15} />
        Няма данни
      </span>
    );
  const state = money(fee.stateFundedPerYear, fee.currency);
  const paid = money(fee.paidPerYear, fee.currency);
  return (
    <div className="fee-summary">
      {state ? `${state} държавна поръчка` : 'държавна поръчка: няма данни'}
      {paid && `, ${paid} платено`}
      {fee.year && <small> ({fee.year})</small>}
      {fee.note && (
        <details className="reading-disclosure compact-disclosure">
          <summary>Условия за таксата</summary>
          <small className="muted">{fee.note}</small>
        </details>
      )}
      {fee.sourceUrl && <Source url={fee.sourceUrl}>Източник</Source>}
    </div>
  );
}

export function years(y: DirectionProfile['years'] | null | undefined): string {
  if (!y) return 'Няма данни';
  if (y.integratedMaster) return `${y.integratedMaster} години (магистър след средно)`;
  if (y.bachelor) return `${y.bachelor} години бакалавър${y.master ? ` + ${y.master} магистър` : ''}`;
  return 'Няма данни';
}

/** Подробност под факта: заглавие („Кой може“) и текст, който става точки. */
export interface FactMore {
  title: string;
  text?: string | null;
}

/**
 * Блок с факт (DESIGN.md): етикет → число → водещо изречение → „Подробности“ (сгънати) → източник.
 * Без рамка: блоковете в една мрежа се делят с тънка линия отгоре.
 */
export function FactBlock({
  label,
  value,
  text,
  more = [],
  sources = [],
  sourceLabels = [],
}: {
  label: string;
  value?: ReactNode;
  text?: string | null;
  more?: FactMore[];
  sources?: (string | null | undefined)[];
  sourceLabels?: string[];
}) {
  const { lead, points: all } = toPoints(text);
  // „… следните стипендии:“ без списъка не казва нищо: до 5 точки остават видими.
  const shown = lead.endsWith(':') ? all.slice(0, 5) : [];
  const points = all.slice(shown.length);
  const extra = more.filter((m) => m.text?.trim());
  const urls = [...new Set(sources.filter((u): u is string => !!u))];
  const [first, ...otherUrls] = urls;
  const name = (i: number) => sourceLabels[i] ?? (i === 0 ? 'Официален източник' : `Източник ${i + 1}`);
  if (!value && !lead && !extra.length) return null;
  return (
    <div className="fact-block">
      <h3>{label}</h3>
      {value && <p className="fact-value">{value}</p>}
      {lead && <p className="fact-lead">{lead}</p>}
      {!!shown.length && (
        <ul className="fact-points">
          {shown.map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ul>
      )}
      {(first || !!points.length || !!extra.length || !!otherUrls.length) && (
        <div className="fact-foot">
          {(!!points.length || !!extra.length || !!otherUrls.length) && (
            <details className="reading-disclosure compact-disclosure fact-more">
              <summary>Подробности</summary>
              {!!points.length && (
                <ul className="fact-points">
                  {points.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              )}
              {extra.map((m) => {
                const t = toPoints(m.text);
                return (
                  <div key={m.title}>
                    <h4>{m.title}</h4>
                    <ul className="fact-points">
                      {[t.lead, ...t.points].filter(Boolean).map((p, i) => (
                        <li key={i}>{p}</li>
                      ))}
                    </ul>
                  </div>
                );
              })}
              {!!otherUrls.length && (
                <p className="fact-sources">
                  {otherUrls.map((u, i) => (
                    <Source key={u} url={u}>
                      {name(i + 1)}
                    </Source>
                  ))}
                </p>
              )}
            </details>
          )}
          {first && <Source url={first}>{name(0)}</Source>}
        </div>
      )}
    </div>
  );
}

/** Числа на работните екрани (админ, учител): етикет → число, в един ред без карти. */
export function Figures({ items, label }: { items: [string, ReactNode][]; label?: string }) {
  return (
    <dl className="fact-blocks figures" aria-label={label}>
      {items.map(([name, value]) => (
        <div className="fact-block" key={name}>
          <dt>{name}</dt>
          <dd className="fact-value">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
