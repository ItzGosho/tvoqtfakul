import { Link, useLocation } from 'react-router-dom';
import type { NavItem } from './navigation';

/**
 * Дали точката от менюто е активна. Освен пътя гледа и параметрите в `to`: „Открий посока“
 * (/directions) и „Каталог“ (/directions?catalogue=1) са един път, но не светват заедно.
 */
export function isNavActive(item: NavItem, pathname: string, search: string): boolean {
  const [path = '', query = ''] = item.to.split('?');
  const under = (p: string) =>
    p.endsWith('/') ? pathname.startsWith(p) : pathname === p || (p !== '/admin' && pathname.startsWith(`${p}/`));
  if ((item.match ?? []).some(under)) return true;
  if (item.exact ? pathname !== path : !under(path)) return false;
  const want = new URLSearchParams(query);
  const have = new URLSearchParams(search);
  if ([...want].length) return [...want].every(([k, v]) => have.get(k) === v);
  // Без параметри: не е активна, ако друга точка на същия път ги иска (напр. ?catalogue=1).
  return !have.has('catalogue');
}

/** Точка от главното меню; активна е и на адресите от `match` (напр. всички страници на „Подготовка“). */
export function NavItemLink({ item, iconSize }: { item: NavItem; iconSize: number }) {
  const { pathname, search } = useLocation();
  const { to, label, Icon } = item;
  const active = isNavActive(item, pathname, search);
  return (
    <Link to={to} className={active ? 'active' : undefined} aria-current={active ? 'page' : undefined}>
      <Icon size={iconSize} />
      {iconSize > 18 ? <span>{label}</span> : label}
    </Link>
  );
}
