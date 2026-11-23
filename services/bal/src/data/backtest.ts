/**
 * Бектест („страница Точност“, M6): колко добре миналогодишният минимум предсказва тазгодишния?
 *
 * Модел (най-простият честен базов модел): прогноза(година Y) = минимум(година Y−1),
 * 1-во класиране, държавна поръчка, група „общо“. Грешка = |реално − прогноза|.
 * Средната грешка (MAE) става границата за колоната „На косъм“.
 */
import type { Programme } from './catalog.js';

export interface BacktestResult {
  pairs: number;
  mae: number;
  median: number;
  within1: number; // дял с грешка ≤ 1.00
  byYear: { from: number; to: number; pairs: number; mae: number }[];
  universities: string[];
}

export function backtest(programmes: Programme[]): BacktestResult {
  const errors: { from: number; to: number; err: number; uni: string }[] = [];
  for (const p of programmes) {
    const r1 = new Map<number, number>();
    for (const m of p.minimums) {
      if (m.round === '1' && m.group === 'общо') r1.set(m.year, m.minBal);
    }
    for (const [year, actual] of r1) {
      const prev = r1.get(year - 1);
      if (prev !== undefined) errors.push({ from: year - 1, to: year, err: Math.abs(actual - prev), uni: p.uni });
    }
  }
  const sorted = errors.map((e) => e.err).sort((a, b) => a - b);
  const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
  const years = [...new Set(errors.map((e) => `${e.from}-${e.to}`))].sort();
  return {
    pairs: errors.length,
    mae: round(mean(sorted)),
    median: round(sorted.length ? sorted[Math.floor(sorted.length / 2)]! : 0),
    within1: round(errors.length ? errors.filter((e) => e.err <= 1).length / errors.length : 0),
    byYear: years.map((y) => {
      const [from, to] = y.split('-').map(Number) as [number, number];
      const es = errors.filter((e) => e.from === from && e.to === to).map((e) => e.err);
      return { from, to, pairs: es.length, mae: round(mean(es)) };
    }),
    universities: [...new Set(errors.map((e) => e.uni))],
  };
}

const round = (x: number) => Math.round(x * 100) / 100;
