import { NavLink } from 'react-router-dom';
import { PREP_PAGES } from '../layout/navigation';

/** Табове на „Подготовка“: ДЗИ и план за БЕЛ · Втори ДЗИ · Календар. */
export function PrepNav() {
  return (
    <nav className="subnav" aria-label="Подготовка">
      {PREP_PAGES.map(({ to, label }) => (
        <NavLink key={to} to={to}>
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
