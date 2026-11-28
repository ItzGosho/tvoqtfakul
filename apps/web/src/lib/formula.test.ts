import { describe, expect, it } from 'vitest';
import { readableFormula } from './formula';
import { missingGradeCounts } from '../components/UniversityProgrammes';
describe('Readable admission formula', () => {
  it('renders the law formula without raw rulebook prose', () => {
    expect(readableFormula('3*DZI(BEL) + DIP_AVG')).toBe('3 × ДЗИ по БЕЛ + успех от дипломата');
  });
  it('preserves precedence, weighted alternatives and fallback order', () => {
    expect(readableFormula('2*(DZI(BEL)+DIP_AVG)')).toBe('2 × (ДЗИ по БЕЛ + успех от дипломата)');
    expect(readableFormula('max(3*DZI(MATH),2*EXAM(MATH))')).toBe(
      'по-високото от (3 × ДЗИ по Математика; 2 × изпит по Математика)',
    );
    expect(readableFormula('coalesce(DZI(BEL),DIP(BEL))')).toBe(
      'първата налична оценка от (ДЗИ по БЕЛ; оценка по БЕЛ от дипломата)',
    );
    expect(readableFormula('1.5*DIP_AVG')).toBe('1,5 × успех от дипломата');
  });
  it('does not invent a formula when the expression is absent or invalid', () => {
    expect(readableFormula(null)).toBeNull();
    expect(readableFormula('3*DZI(')).toBeNull();
  });
});
it('counts each missing grade once per programme and retains alternatives', () => {
  expect(
    missingGradeCounts([
      { missing: [{ anyOf: ['DZI:MATH', 'EXAM:MATH'] }, { anyOf: ['DZI:MATH'] }] },
      { missing: [{ anyOf: ['DZI:MATH'] }] },
      { missing: [] },
    ]),
  ).toEqual([
    ['DZI:MATH', 2],
    ['EXAM:MATH', 1],
  ]);
});
