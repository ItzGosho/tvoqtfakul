// Малки парчета за факти с източник: да/не/няма данни, такса, продължителност.
import type { AmenitySummary, DirectionProfile } from '../lib/types';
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
