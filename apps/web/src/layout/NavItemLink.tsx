import { Link, useLocation } from 'react-router-dom';
import type { NavItem } from './navigation';

/** Точка от главното меню; активна е и на адресите от `match` (напр. всички страници на „Подготовка“). */
export function NavItemLink({ item, iconSize }: { item: NavItem; iconSize: number }) {
  const { pathname, search } = useLocation();
  const { to, label, Icon, match = [] } = item;
  const also = match.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const [target, query] = to.split('?');
  const pathMatches = pathname === target || (target !== '/admin' && pathname.startsWith(target + '/'));
  const catalogue = new URLSearchParams(search).has('catalogue');
  const queryMatches = query ? catalogue : target !== '/directions' || !catalogue;
  const active = (pathMatches && queryMatches) || also;
  return (
    <Link to={to} className={active ? 'active' : undefined} aria-current={active ? 'page' : undefined}>
      <Icon size={iconSize} />
      {iconSize > 18 ? <span>{label}</span> : label}
    </Link>
  );
}
