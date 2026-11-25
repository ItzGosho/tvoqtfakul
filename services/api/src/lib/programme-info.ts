/**
 * Допълнителна информация за специалност: учебен план (какво учиш) и как е било в минали години
 * (минимални балове по години и класирания).
 */
import { data } from './data.js';

/** Кодовете на университетите в curricula.json са различни от тези в услугата за бал. */
const CURRICULA_UNI: Record<string, string> = {
  'MU-SOFIA': 'MUS',
  'MU-PLOVDIV': 'MUP',
  'TU-SOFIA': 'TUS',
  'TU-VARNA': 'TUV',
  'IUE-VARNA': 'IUV',
};

const norm = (s: string) => s.toLocaleLowerCase('bg').replace(/\s+/g, ' ').trim();

interface CurriculumRecord {
  uni: string;
  programme: string;
  direction_code: string;
  years: number | null;
  subjects_year1: { name: string; semester: number | null; ects: number | null; type: string }[];
  url: string | null;
  notes: string | null;
}

/** Учебен план с предмети за 1-ви курс, ако е събран за тази специалност. */
export function curriculumFor(uni: string, programmeName: string) {
  const records = data().curricula as unknown as CurriculumRecord[];
  const r = records.find((c) => (CURRICULA_UNI[c.uni] ?? c.uni) === uni && norm(c.programme) === norm(programmeName));
  if (!r || !r.subjects_year1?.length) return null;
  return {
    years: r.years,
    subjectsYear1: r.subjects_year1,
    sourceUrl: r.url,
    notes: r.notes,
  };
}

interface MinRow {
  year: number;
  round: string;
  group: string;
  minBal: number;
  sourceUrl: string;
}

/**
 * Минимумите по години в кратък вид: най-ниският минимум от 1-во класиране (държавна поръчка)
 * и от платено обучение. Пълната таблица остава в детайла на специалността.
 */
export function historyFrom(minimums: MinRow[]) {
  const years = [...new Set(minimums.map((m) => m.year))].sort((a, b) => b - a);
  return years.map((year) => {
    const rows = minimums.filter((m) => m.year === year);
    const state = rows.filter((m) => m.round === '1' && !m.group.includes('платено')).map((m) => m.minBal);
    const paid = rows.filter((m) => m.group.includes('платено')).map((m) => m.minBal);
    return {
      year,
      firstRoundMin: state.length ? Math.min(...state) : null,
      paidMin: paid.length ? Math.min(...paid) : null,
      rounds: [...new Set(rows.map((m) => m.round))],
      sourceUrl: rows[0]?.sourceUrl ?? null,
    };
  });
}
