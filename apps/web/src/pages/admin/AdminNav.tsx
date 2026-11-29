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
        ['/admin/usage', 'Разход за ИИ'],
      ].map(([to, label]) => (
        <NavLink key={to} to={to!} end={to === '/admin'}>
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

/** Филтър по статус на заявка (консултанти, учители): превключвател като в сравнението. */
export function StatusFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="segmented admin-filter" role="group" aria-label="Статус">
      {[
        ['pending', 'Чакащи'],
        ['approved', 'Одобрени'],
        ['rejected', 'Отхвърлени'],
      ].map(([v, label]) => (
        <button key={v} type="button" className="secondary" aria-pressed={value === v} onClick={() => onChange(v!)}>
          {label}
        </button>
      ))}
    </div>
  );
}
