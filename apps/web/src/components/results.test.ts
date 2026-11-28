import { describe, expect, it } from 'vitest';
import { preferFirst } from './results';

const row = (id: string, directionCode: string) => ({ id, programme: { directionCode } });

describe('калкулатор: твоите направления първи', () => {
  it('специалностите от теста са най-горе, без да се разбърква останалият ред', () => {
    const rows = [row('a', '3.6'), row('b', '4.6'), row('c', '3.8'), row('d', '4.6')];
    expect(preferFirst(rows, ['4.6']).map((r) => r.id)).toEqual(['b', 'd', 'a', 'c']);
    expect(preferFirst(rows, []).map((r) => r.id)).toEqual(['a', 'b', 'c', 'd']);
  });
});
