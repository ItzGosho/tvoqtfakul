import { describe, expect, it } from 'vitest';
import { collectVars, evaluate, invert, maxPossible, parse, ParseError } from '../src/dsl/index.js';

describe('parser', () => {
  it('parses sums, products, numbers and variables', () => {
    expect(parse('3*DZI(BEL) + DIP_AVG')).toEqual({
      k: 'add',
      items: [
        {
          k: 'mul',
          items: [
            { k: 'num', v: 3 },
            { k: 'var', kind: 'DZI', code: 'BEL' },
          ],
        },
        { k: 'var', kind: 'DIP_AVG', code: 'AVG' },
      ],
    });
  });

  it('parses max/coalesce with nested expressions and decimals', () => {
    const ast = parse('max(2.5*DZI(ENG), 2*DZI2(ENG), 0.8*DZI(BEL)) + coalesce(DZI(BEL), DIP(BEL))');
    expect([...collectVars(ast)].sort()).toEqual(['DIP:BEL', 'DZI2:ENG', 'DZI:BEL', 'DZI:ENG']);
  });

  it('respects parentheses', () => {
    expect(evaluate(parse('2*(DIP(MATH) + 1)'), { 'DIP:MATH': 5 }).value).toBe(12);
  });

  it('изважда само число (НБУ: 7×А + 75×(Д−2) = 175×ТОП + 75×Д − 500); формулата остава монотонна', () => {
    const f = parse('175*EXAM(TOP) + 75*DZI(BEL) - 500');
    expect(evaluate(f, { 'EXAM:TOP': 5.2, 'DZI:BEL': 5 }).value).toBeCloseTo(7 * 80 + 75 * 3);
    expect(maxPossible(f)).toBe(1000);
    expect(invert(f, { 'DZI:BEL': 5 }, 'EXAM:TOP', 785)).toEqual({ status: 'needed', grade: 5.2 });
  });

  it.each([
    ['3*DZI(BEL) -', 'След „-“ може да има само число'],
    ['3*DZI(BEL) - DZI(MATH)', 'След „-“ може да има само число'],
    ['FOO(BEL)', 'Непозната функция'],
    ['DZI(3)', 'код на предмет'],
    ['max(DZI(BEL)', 'Очаква се „)“'],
    ['DZI(BEL) DZI(ENG)', 'Излишен текст'],
    ['', 'Неочакван'],
  ])('rejects %j', (src, msg) => {
    expect(() => parse(src)).toThrow(ParseError);
    expect(() => parse(src)).toThrow(msg);
  });
});

describe('evaluate', () => {
  it('DZI2 falls back to DZI only when the formula does not tell the two levels apart', () => {
    // Само профилирано ниво в израза: общото ниво се приема (документирано допускане).
    expect(evaluate(parse('3*DZI2(ENG)'), { 'DZI:ENG': 5 }).value).toBe(15);
    // ВТУ: общо ниво ×2, профилирано ×2,4. Общото ниво не бива да получава ×2,4.
    const vtu = parse('max(2*DZI(ENG), 2.4*DZI2(ENG))');
    expect(evaluate(vtu, { 'DZI:ENG': 5 }).value).toBe(10);
    expect(evaluate(vtu, { 'DZI2:ENG': 5 }).value).toBe(12);
  });

  const law = parse('3*DZI(BEL) + DIP_AVG');

  it('computes a weighted sum with a breakdown', () => {
    const r = evaluate(law, { 'DZI:BEL': 5.5, 'DIP:AVG': 5.8 });
    expect(r.value).toBeCloseTo(22.3);
    expect(r.contributions).toEqual([
      { key: 'DZI:BEL', grade: 5.5, coef: 3, points: 16.5 },
      { key: 'DIP:AVG', grade: 5.8, coef: 1, points: 5.8 },
    ]);
  });

  it('reports what is missing in a sum', () => {
    const r = evaluate(law, { 'DIP:AVG': 5 });
    expect(r.value).toBeNull();
    expect(r.missing).toEqual([{ anyOf: ['DZI:BEL'] }]);
  });

  it('max skips missing options and picks the best available', () => {
    const ast = parse('max(3*DZI(MATH), 3*DZI(INF), 2*DZI2(ENG))');
    const r = evaluate(ast, { 'DZI:INF': 5, 'DZI2:ENG': 6 });
    expect(r.value).toBe(15);
    expect(r.contributions).toEqual([{ key: 'DZI:INF', grade: 5, coef: 3, points: 15 }]);
  });

  it('max with every option missing asks for any one of them', () => {
    const r = evaluate(parse('max(DZI(MATH), DZI(INF))'), {});
    expect(r.missing).toEqual([{ anyOf: ['DZI:MATH', 'DZI:INF'] }]);
  });

  it('coalesce takes the first available, not the largest', () => {
    const ast = parse('coalesce(DZI(BEL), DIP(BEL))');
    expect(evaluate(ast, { 'DZI:BEL': 4, 'DIP:BEL': 6 }).value).toBe(4);
    expect(evaluate(ast, { 'DIP:BEL': 6 }).value).toBe(6);
  });

  it('a profile-level ДЗИ satisfies a general-level requirement (documented assumption)', () => {
    expect(evaluate(parse('2*DZI2(ENG)'), { 'DZI:ENG': 5 }).value).toBe(10);
  });

  it('maxPossible = all grades 6.00', () => {
    expect(maxPossible(law)).toBe(24);
    expect(maxPossible(parse('3*max(DZI(MATH), 0.8*DZI(BEL)) + 2*DIP(MATH)'))).toBe(30);
  });
});

describe('invert', () => {
  const law = parse('3*DZI(BEL) + DIP_AVG');

  it('finds the minimal grade to reach a target', () => {
    // 3*g + 5.80 ≥ 23.40 → g ≥ 5.8667 → 5.87
    expect(invert(law, { 'DIP:AVG': 5.8 }, 'DZI:BEL', 23.4)).toEqual({ status: 'needed', grade: 5.87 });
  });

  it('says "already" when even 3.00 reaches the target', () => {
    expect(invert(law, { 'DIP:AVG': 6 }, 'DZI:BEL', 10)).toEqual({ status: 'already', grade: 3 });
  });

  it('says "unreachable" when 6.00 is not enough', () => {
    expect(invert(law, { 'DIP:AVG': 4 }, 'DZI:BEL', 23)).toEqual({ status: 'unreachable' });
  });

  it('says "irrelevant" when the grade cannot make the bal computable', () => {
    expect(invert(law, {}, 'DZI:ENG', 20)).toEqual({ status: 'irrelevant' });
  });

  it('works through max(): a new option can beat the current best', () => {
    const ast = parse('DIP_AVG + max(4*DZI(MATH), 3*DZI(BEL))');
    // BEL 5.00 дава 5.5 + 15 = 20.5; за 23.5 по математика трябва 4*g ≥ 18 → 4.50
    expect(invert(ast, { 'DIP:AVG': 5.5, 'DZI:BEL': 5 }, 'DZI:MATH', 23.5)).toEqual({ status: 'needed', grade: 4.5 });
  });
});
