import { NavLink } from 'react-router-dom';

export function AdminNav() {
  return (
    <nav className="subnav" aria-label="Администрация">
      {[
        ['/admin', 'Преглед'],
        ['/admin/consultants', 'Консултанти'],
        ['/admin/formulas', 'Формули'],
        ['/admin/minimums', 'Минимуми'],
        ['/admin/flags', 'Флагове'],
        ['/admin/audit', 'Одит'],
        ['/admin/usage', 'AI разход'],
      ].map(([to, label]) => (
        <NavLink key={to} to={to!} end={to === '/admin'}>
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
