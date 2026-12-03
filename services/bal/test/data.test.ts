/**
 * Проверка на самите данни (не на кода): хваща грешки при извличането на формулите.
 */
import { describe, expect, it } from 'vitest';
import { evaluate } from '../src/dsl/index.js';
import { loadCatalog } from '../src/data/catalog.js';

const catalog = loadCatalog();
const withExpr = catalog.programmes.filter((p) => p.expr);

/**
 * Известни несъответствия: коефициентите са изведени от максималния бал, а не прочетени
 * директно (виж data/formulas/README_MUS.md). Трябва ръчна проверка в справочника на МУ-София.
 * Ако някой поправи формулата, тестът ще изисква да се махне оттук.
 */
// ЮЗУ „Дизайн и технологии за облекло и текстил“: документът казва 24, а формулата стига 18; 24 се получава само
// с удвоения държавен изпит за професионална квалификация, който езикът не изразява (виж notes).
const KNOWN_MAX_MISMATCHES = [
  'mus-lekarski-asistent-redovna',
  'mus-kineziterapiya-redovna',
  'swu-dizayn-i-tehnologii-za-obleklo-i-tekstil-redovna',
];

describe('data/formulas', () => {
  it('has the expected number of programmes', () => {
    expect(catalog.programmes.length).toBeGreaterThanOrEqual(400);
    expect(withExpr.length).toBeGreaterThanOrEqual(400);
  });

  it('every formula parses', () => {
    const failed = withExpr.filter((p) => p.parseError).map((p) => `${p.id}: ${p.parseError}`);
    expect(failed).toEqual([]);
  });

  it('every formula reaches exactly its published maximum when all grades are 6.00', () => {
    const mismatches = withExpr
      .filter((p) => p.maxBal !== null && Math.abs((p.computedMax ?? 0) - p.maxBal) > 0.005)
      .map((p) => p.id)
      .sort();
    expect(mismatches).toEqual([...KNOWN_MAX_MISMATCHES].sort());
  });

  it('every record has a source', () => {
    expect(catalog.programmes.filter((p) => !p.sourceUrl.startsWith('http')).map((p) => p.id)).toEqual([]);
  });

  it('ids are unique', () => {
    expect(new Set(catalog.programmes.map((p) => p.id)).size).toBe(catalog.programmes.length);
  });

  it('only known programmes have minimums rejected as incompatible with the current formula', () => {
    // СУ Туризъм: минимумите за 2025 (до 33.71) са над максимума на формулата за 2026 (24).
    // Или формулата е сменена, или съвпадението по име е с друга специалност. За проверка на ръка.
    const rejected = catalog.programmes.filter((p) => p.rejectedMinimums.length > 0).map((p) => p.id);
    expect(rejected).toEqual(['su-turizam-redovna']);
  });

  it('minimum scores are within a sane range for their programme', () => {
    const bad = catalog.programmes.flatMap((p) =>
      p.minimums
        .filter((m) => m.minBal <= 0 || (p.computedMax !== null && m.minBal > p.computedMax + 0.005))
        .map((m) => `${p.id} ${m.year}/${m.round}/${m.group}: ${m.minBal} > ${p.computedMax}`),
    );
    expect(bad).toEqual([]);
  });
});

/**
 * Ръчно сметнати казуси: формулата е проверена срещу текста на справочника (formula_text),
 * а резултатът е сметнат на ръка. Целта по плана е ~25 (по 3 на университет).
 */
describe('hand-computed cases', () => {
  const cases: { id: string; grades: Record<string, number>; expected: number; why: string }[] = [
    {
      id: 'su-pravo-redovna',
      grades: { 'DZI:BEL': 5.5, 'DIP:AVG': 5.8 },
      expected: 22.3,
      why: '3 × 5.50 + 5.80',
    },
    {
      id: 'su-kompyutarni-nauki-redovna',
      grades: { 'DZI:MATH': 5, 'DIP:MATH': 6 },
      expected: 22.25,
      why: '3.25 × 5.00 (ДЗИ мат.) + 6.00 (диплома мат.)',
    },
    {
      id: 'mus-meditsina-redovna',
      grades: { 'DZI:BEL': 5, 'EXAM:BIO': 5.5, 'EXAM:CHEM': 5 },
      expected: 36.5,
      why: '5.00 + 3 × 5.50 + 3 × 5.00',
    },
    {
      id: 'unwe-ikonomika-redovna',
      grades: { 'DIP:AVG': 5.5, 'DZI:MATH': 4.5, 'DZI:BEL': 5 },
      expected: 23.5,
      why: '5.50 + max(4 × 4.50, 3 × 5.00) = 5.50 + 18.00',
    },
  ];

  it.each(cases)('$id: $why = $expected', ({ id, grades, expected }) => {
    const p = catalog.byId.get(id);
    expect(p, `няма ${id}`).toBeDefined();
    expect(evaluate(p!.ast!, grades).value).toBeCloseTo(expected, 2);
  });
});
