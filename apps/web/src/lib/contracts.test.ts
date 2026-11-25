import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { parseGrade, safeUrl } from './format';
import { asMatch } from '../components/results';
import type { Assessment } from './types';
afterEach(() => vi.unstubAllGlobals());
describe('Bulgarian grades', () => {
  it('accepts comma decimals and rejects invalid grades', () => {
    expect(parseGrade(' 5,75 ')).toBe(5.75);
    expect(parseGrade('2')).toBe(2);
    expect(parseGrade('6.00')).toBe(6);
    for (const value of ['', ' ', '1,99', '6,01', 'NaN', '5,5,5']) expect(parseGrade(value)).toBeNull();
  });
  it('keeps unknown and missing results separate from rejection', () => {
    const results = [
      { programme: { id: 'missing' }, column: null, bal: null },
      { programme: { id: 'unknown' }, column: 'unknown', bal: 22 },
      { programme: { id: 'close' }, column: 'close', bal: 20 },
    ] as Assessment[];
    const match = asMatch(results, 2);
    expect(match.out).toHaveLength(0);
    expect(match.unknown).toHaveLength(1);
    expect(match.notEligible).toHaveLength(1);
    expect(match.close).toHaveLength(1);
  });
});
describe('API contract', () => {
  it('includes CSRF for every write and sends JSON', async () => {
    const fetch = vi.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ ok: true }))));
    vi.stubGlobal('fetch', fetch);
    for (const method of ['POST', 'PUT', 'DELETE'] as const) {
      await api(method, '/api/me/profile', { grades: { 'DZI:BEL': 5.5 } });
      expect(fetch).toHaveBeenLastCalledWith(
        '/api/me/profile',
        expect.objectContaining({
          method,
          headers: expect.objectContaining({ 'x-requested-with': 'kurs', 'content-type': 'application/json' }),
          body: JSON.stringify({ grades: { 'DZI:BEL': 5.5 } }),
        }),
      );
    }
  });
  it('preserves Bulgarian API errors and fields', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({ message: 'Невалидна оценка', fields: [{ field: 'grades', problem: 'invalid' }] }),
            { status: 422 },
          ),
        ),
    );
    await expect(api('PUT', '/api/me/profile', {})).rejects.toMatchObject({
      status: 422,
      message: 'Невалидна оценка',
      body: { fields: [{ field: 'grades', problem: 'invalid' }] },
    });
  });
  it('handles empty 204 responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    expect(await api('DELETE', '/api/me')).toBeNull();
  });
  it('accepts only HTTP(S) source links', () => {
    expect(safeUrl('javascript:alert(1)')).toBeUndefined();
    expect(safeUrl('data:text/html,x')).toBeUndefined();
    expect(safeUrl('https://example.org/source')).toBe('https://example.org/source');
  });
});
