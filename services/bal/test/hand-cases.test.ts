/**
 * Ръчно сметнати балове (решение Q8: ~25 случая заедно с data.test.ts).
 * Очакваната стойност е сметната на ръка от текста на формулата, НЕ от програмата –
 * така тестът хваща грешки и в парсера, и в данните.
 */
import { describe, expect, it } from 'vitest';
import { evaluate, round2, type Grades } from '../src/dsl/index.js';
import { loadCatalog } from '../src/data/catalog.js';

const catalog = loadCatalog();
const bal = (id: string, g: Grades) => {
  const p = catalog.byId.get(id);
  if (!p?.ast) throw new Error(`няма ${id}`);
  const v = evaluate(p.ast, g).value;
  return v === null ? null : round2(v);
};

const CASES: [string, string, Grades, number | null][] = [
  // [id, сметка на ръка, оценки, очакван бал]
  [
    'iuv-agraren-biznes-redovna',
    '5 + 0.5·5 + 0.5·4 + max(3·4, 2·6)',
    { 'DIP:AVG': 5, 'DIP:BEL': 5, 'DIP:MATH': 4, 'DZI:MATH': 4, 'DZI:ENG': 6 },
    21.5,
  ],
  ['mup-meditsina-redovna', '5 + 3·5.5 + 3·4.5', { 'DZI:BEL': 5, 'EXAM:BIO': 5.5, 'EXAM:CHEM': 4.5 }, 35],
  ['mup-meditsinska-sestra-redovna', '4·5 + 2·4', { 'EXAM:ETHICS': 5, 'DZI:BEL': 4 }, 28],
  [
    'mup-meditsinska-sestra-po-diploma-pri-svobodni-mesta-redovna',
    '2·4.5 + 2·6 + 2·5',
    { 'DZI:BEL': 4.5, 'DIP:BIO': 6, 'DIP:CHEM': 5 },
    31,
  ],
  ['mus-meditsinska-sestra-redovna', '5 + 2·6', { 'DZI:BEL': 5, 'EXAM:ORAL': 6 }, 17],
  ['mus-obshtestveno-zdrave-i-zdraven-menidzhmant-redovna', '4 + 2·5.5', { 'DZI:BEL': 4, 'DIP:AVG': 5.5 }, 15],
  [
    'pu-matematika-redovna',
    '3·max(4, 0.8·6) + 2·5 + max(5, 6)',
    { 'DZI:MATH': 4, 'DZI:BEL': 6, 'DIP:MATH': 5, 'DIP:INF': 6 },
    30.4,
  ],
  ['pu-balgarska-filologiya-redovna', '6·max(4.5, 5)', { 'DZI:BEL': 4.5, 'EXAM:KSI_BG': 5 }, 30],
  ['pu-ruska-filologiya-redovna', 'max(6·5, 3·6 + 3·6)', { 'DZI:RUS': 5, 'DZI:BEL': 6, 'DIP:ENG': 6 }, 36],
  ['pu-ruska-filologiya-redovna', 'max(6·5.5, —) — вторият клон няма оценки', { 'DZI:RUS': 5.5 }, 33],
  ['su-filosofiya-redovna', 'max(3·6, 3·4, 2.5·6 [DZI2→DZI]) + 5', { 'DZI:PHIL': 6, 'DZI:BEL': 4, 'DIP:PHIL': 5 }, 23],
  ['su-filosofiya-redovna', 'max(3·4, 2.5·6) + 5', { 'DZI2:PHIL': 6, 'DZI:BEL': 4, 'DIP:PHIL': 5 }, 20],
  [
    'su-psihologiya-redovna',
    'max(3·5, 2.5·5.5) + 6 + max(5, 5.5)',
    { 'DZI:BEL': 5, 'DZI:ENG': 5.5, 'DIP:BEL': 6, 'DIP:MATH': 5, 'DIP:BIO': 5.5 },
    26.5,
  ],
  [
    'su-sotsiologiya-redovna',
    'max(3·4, 2.5·6) + 5 + 6',
    { 'DZI2:ENG': 6, 'DZI:MATH': 4, 'DIP:BEL': 5, 'DIP:HIST': 6 },
    26,
  ],
  [
    'tus-avtomatika-informatsionna-i-upravlyavashta-tehnika-redovna',
    '6 + max(5, 6) + max(2.5·5, 3·4.5)',
    { 'DIP:MATH': 6, 'DIP:PHYS': 5, 'DIP:INF': 6, 'DZI:BEL': 5, 'DZI:MATH': 4.5 },
    25.5,
  ],
  [
    'tus-inzheneren-dizayn-redovna',
    '5 + 6 + 1.5·5 + 1.5·4',
    { 'DIP:MATH': 5, 'DIP:IT': 6, 'EXAM:DRAWING': 5, 'EXAM:COMPOSITION': 4 },
    24.5,
  ],
  [
    'tus-kompyutarno-i-softuerno-inzhenerstvo-redovna',
    'няма ДЗИ/изпит от списъка → не може',
    { 'DIP:MATH': 6, 'DIP:INF': 6, 'DZI:BEL': 6 },
    null,
  ],
  [
    'tuv-avtomatika-informatsionni-i-upravlyavashti-kompyutarni-sistemi-redovna',
    'max(3.5·5, 2·6) + 5 + 5.2',
    { 'DZI:MATH': 5, 'DZI:BEL': 6, 'DIP:MATH': 5, 'DIP:AVG': 5.2 },
    27.7,
  ],
  [
    'tuv-softuerni-i-internet-tehnologii-redovna',
    'max(2·6, 2·5) + 4 + 4.5',
    { 'DZI:ENG': 6, 'DZI:BEL': 5, 'DIP:MATH': 4, 'DIP:AVG': 4.5 },
    20.5,
  ],
  ['tuv-inzhenerna-ekologiya-redovna', '3·5 + 6 + 5', { 'EXAM:PHYS': 5, 'DIP:CHEM': 6, 'DIP:AVG': 5 }, 26],
  ['unwe-makroikonomika-redovna', '5.5 + max(4·4, 3·6)', { 'DIP:AVG': 5.5, 'DZI:MATH': 4, 'DZI:GEO': 6 }, 23.5],
  ['unwe-pravo-redovna', '6 + 2·max(5, 5.5) + 5', { 'DIP:AVG': 6, 'DZI:BEL': 5, 'EXAM:EPI_BEL': 5.5 }, 22],
  ['unwe-medii-i-zhurnalistika-redovna', '5 + 3·4', { 'DIP:AVG': 5, 'DZI:BEL': 4 }, 17],
];

describe('ръчно сметнати балове', () => {
  it.each(CASES)('%s: %s', (id, _how, grades, expected) => {
    expect(bal(id, grades)).toBe(expected);
  });

  it('липсващата оценка се съобщава като група „една от“', () => {
    const p = catalog.byId.get('tus-kompyutarno-i-softuerno-inzhenerstvo-redovna')!;
    const r = evaluate(p.ast!, { 'DIP:MATH': 6, 'DIP:INF': 6, 'DZI:BEL': 6 });
    expect(r.missing.some((m) => m.anyOf.includes('DZI:MATH') && m.anyOf.includes('EXAM:MATH_TEST'))).toBe(true);
  });
});
