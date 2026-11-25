/** Срокове на университетите от data/calendar/ (2027, а за ориентир и 2026). */
import { data, type CalendarEvent } from './data.js';

/** Кодовете в календара са на кирилица (СУ, ПУ…); в API-то ползваме латинските (SU, PU…). */
export const UNI_CODES: Record<string, string> = {
  СУ: 'SU',
  ПУ: 'PU',
  УНСС: 'UNWE',
  ТУ: 'TUS',
  'ТУ-София': 'TUS',
  'ТУ-Варна': 'TUV',
  ИУВ: 'IUV',
  'ИУ-Варна': 'IUV',
  МУС: 'MUS',
  'МУ-София': 'MUS',
  МУП: 'MUP',
  'МУ-Пловдив': 'MUP',
};
export const uniCode = (u: string) => UNI_CODES[u] ?? u;

export function uniEvents(year: 2026 | 2027, unis: string[] | null) {
  return (data().calendar[year] as CalendarEvent[])
    .map((e) => ({ ...e, uniCode: uniCode(e.uni) }))
    .filter((e) => !unis || unis.includes(e.uniCode));
}
