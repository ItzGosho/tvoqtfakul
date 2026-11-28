import { describe, expect, it } from 'vitest';
import { navFor } from './navigation';
import { isNavActive } from './NavItemLink';

const guest = navFor(null);
const activeAt = (url: string) => {
  const [pathname = '', q] = url.split('?');
  return guest.filter((i) => isNavActive(i, pathname, q ? `?${q}` : '')).map((i) => i.label);
};

describe('активна точка в менюто', () => {
  it('„Открий посока“ и „Каталог“ не светват заедно', () => {
    expect(activeAt('/directions')).toEqual(['Открий посока']);
    expect(activeAt('/directions?catalogue=1')).toEqual(['Каталог']);
    expect(activeAt('/directions/4.6')).toEqual(['Каталог']);
    expect(activeAt('/compare')).toEqual(['Сравни']);
    expect(activeAt('/')).toEqual([]);
  });
  it('за влязъл ученик (без „Каталог“) направлението е под „Открий посока“', () => {
    const student = navFor({ role: 'student' } as Parameters<typeof navFor>[0]);
    expect(student.filter((i) => isNavActive(i, '/directions/4.6', '')).map((i) => i.label)).toEqual(['Открий посока']);
  });
  it('„/admin“ не светва на подстраниците си', () => {
    const admin = navFor({ role: 'admin' } as Parameters<typeof navFor>[0]);
    const at = (p: string) => admin.filter((i) => isNavActive(i, p, '')).map((i) => i.label);
    expect(at('/admin/consultants')).toEqual(['Консултанти']);
    expect(at('/admin')).toEqual(['Преглед']);
  });
});
