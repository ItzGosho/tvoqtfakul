import { NavLink, useLocation } from 'react-router-dom';
import type { NavItem } from './navigation';

/** Точка от главното меню; активна е и на адресите от `match` (напр. всички страници на „Подготовка“). */
export function NavItemLink({ item, iconSize }: { item: NavItem; iconSize: number }) {
  const { pathname } = useLocation();
  const { to, label, Icon, match = [] } = item;
  const also = match.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  return (
    <NavLink
      to={to}
      end={to === '/admin'}
      className={({ isActive }) => (isActive || also ? 'active' : undefined)}
      aria-current={also ? 'page' : undefined}
    >
      <Icon size={iconSize} />
      {iconSize > 18 ? <span>{label}</span> : label}
    </NavLink>
  );
}
