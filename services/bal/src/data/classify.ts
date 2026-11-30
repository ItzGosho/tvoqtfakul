/**
 * Трите колони: Влизаш / На косъм / Нереалистично.
 *
 * Правило:
 *  - „Влизаш“: бал ≥ минимума от 1-во класиране (държавна поръчка) от последната година, за която
 *    университетът е публикувал минимуми (`forecastYear`). Старите години са само история: ако
 *    специалността няма ред за последната година, прогноза няма (колона „unknown“);
 *  - „На косъм“: под това, но ≥ най-ниския минимум от всички класирания − граница на грешката;
 *  - „Нереалистично“: всичко останало.
 * Границата на грешката е средната грешка на прогнозата от бектеста (виж backtest.ts).
 * Ако полът не е посочен, а университетът класира мъже и жени отделно, взимаме по-високия
 * минимум (по-предпазливо).
 */
import type { MinRow, Programme } from './catalog.js';

export type Gender = 'm' | 'f';
export type Column = 'in' | 'close' | 'out' | 'unknown';

export interface Thresholds {
  year: number;
  round1: number; // праг за „Влизаш“
  floor: number; // най-ниският минимум през класиранията
}

const isPaid = (g: string) => g.includes('платено');

function groupAllowed(group: string, gender?: Gender): boolean {
  const base = group.replace(/\s*\(платено\)\s*/, '').trim() || 'общо';
  if (base === 'платено' || base === 'общо') return true;
  if (!gender) return base === 'мъже' || base === 'жени';
  return gender === 'm' ? base === 'мъже' : base === 'жени';
}

export function thresholds(
  p: Pick<Programme, 'minimums' | 'forecastYear'>,
  paid: boolean,
  gender?: Gender,
): Thresholds | null {
  const rows = p.minimums.filter((m) => isPaid(m.group) === paid && groupAllowed(m.group, gender));
  if (rows.length === 0) return null;
  const year = p.forecastYear ?? Math.max(...rows.map((m) => m.year));
  const ofYear = rows.filter((m) => m.year === year);
  if (ofYear.length === 0) return null;

  // За всяко класиране: най-високият минимум сред допустимите групи (предпазливо).
  const perRound = new Map<string, number>();
  for (const m of ofYear) perRound.set(m.round, Math.max(perRound.get(m.round) ?? -Infinity, m.minBal));
  const round1 = perRound.get('1') ?? Math.max(...perRound.values());
  const floor = Math.min(...perRound.values());
  return { year, round1, floor };
}

export function classify(bal: number, t: Thresholds | null, margin: number): Column {
  if (!t) return 'unknown';
  if (bal >= t.round1) return 'in';
  if (bal >= t.floor - margin) return 'close';
  return 'out';
}

export type { MinRow };
