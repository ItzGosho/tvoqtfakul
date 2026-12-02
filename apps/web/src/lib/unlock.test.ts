import { describe, expect, it } from 'vitest';
import { covers, unlockOptions } from './unlock';

const row = (id: string, ...missing: string[][]) => ({
  programme: { id },
  missing: missing.map((anyOf) => ({ anyOf })),
});

describe('калкулатор: кои оценки отключват най-много', () => {
  it('една оценка отключва специалностите, на които стига сама (и тези с алтернативи)', () => {
    const options = unlockOptions([
      row('a', ['DZI:MATH']),
      row('b', ['DZI:MATH', 'DZI:IT']),
      row('c', ['DZI:IT']),
      row('d', ['DZI:MATH'], ['DZI:MATH']),
    ]);
    expect(options.map((o) => [o.id, o.ids])).toEqual([
      ['DZI:MATH', ['a', 'b', 'd']],
      ['DZI:IT', ['b', 'c']],
    ]);
  });

  it('специалност, която иска две различни оценки, е в комбинацията, не в отделните оценки', () => {
    const options = unlockOptions([
      row('a', ['EXAM:BIO'], ['EXAM:CHEM']),
      row('b', ['EXAM:CHEM'], ['EXAM:BIO'], ['EXAM:BIO']),
      row('c', ['EXAM:BIO']),
    ]);
    expect(options).toEqual([
      { id: 'EXAM:BIO+EXAM:CHEM', groups: [{ anyOf: ['EXAM:BIO'] }, { anyOf: ['EXAM:CHEM'] }], ids: ['a', 'b', 'c'] },
      { id: 'EXAM:BIO', groups: [{ anyOf: ['EXAM:BIO'] }], ids: ['c'] },
    ]);
  });

  it('ДЗИ по предмета покрива и профилирания ДЗИ (както bal), без втори ред за същото', () => {
    expect(covers('DZI:MATH', 'DZI2:MATH')).toBe(true);
    expect(covers('DZI2:MATH', 'DZI:MATH')).toBe(false);
    const options = unlockOptions([row('a', ['DZI2:MATH']), row('b', ['DZI:MATH'])]);
    expect(options.map((o) => [o.id, o.ids])).toEqual([['DZI:MATH', ['a', 'b']]]);
  });

  it('не предлага оценка, която човекът вече е въвел', () => {
    const options = unlockOptions([row('a', ['DZI2:BEL', 'DZI:HIST'])], ['DZI:BEL']);
    expect(options.map((o) => o.id)).toEqual(['DZI:HIST', 'DZI2:BEL']);
  });

  it('без липсващи оценки няма опции', () => {
    expect(unlockOptions([{ programme: { id: 'a' }, missing: [] }, { programme: null }])).toEqual([]);
  });
});
