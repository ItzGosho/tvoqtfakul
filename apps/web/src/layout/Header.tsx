import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Compass, LogOut, Menu, Moon, Sun, X } from '../components/icons';
import { ErrorBox } from '../components/ui';
import { api } from '../lib/api';
import { useMutation } from '../lib/query';
import { useSession } from '../lib/session';
import { forgetSession, usePageChange, useTheme } from './hooks';
import type { NavItem } from './navigation';

export function Header({ nav }: { nav: NavItem[] }) {
  const { user } = useSession();
  const navigate = useNavigate();
  const theme = useTheme();
  const [menu, setMenu] = useState(false);
  usePageChange(() => setMenu(false));
  const logout = useMutation({
    mutationFn: () => api('POST', '/api/auth/logout'),
    onSuccess: () => {
      forgetSession();
      navigate('/calculator');
    },
  });

  return (
    <header className="site-header">
      <div className="header-inner">
        <Link to="/" className="brand" aria-label="Курс — начало">
          <Compass size={29} />
          <span>
            курс<span className="brand-period">.</span>
          </span>
        </Link>
        <nav className="desktop-nav" aria-label="Основна навигация">
          {nav.map(({ to, label, Icon }) => (
            <NavLink key={to} to={to} end={to === '/admin'}>
              <Icon size={17} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="header-actions">
          <button
            className="icon-button theme-button"
            aria-label={theme.dark ? 'Включи светъл режим' : 'Включи тъмен режим'}
            onClick={theme.toggle}
          >
            {theme.dark ? <Sun /> : <Moon />}
          </button>
          {user ? (
            <>
              <Link
                className="avatar"
                to={user.role === 'student' ? '/profile' : '/settings'}
                aria-label={`Профил: ${user.name}`}
              >
                {user.name.slice(0, 1)}
              </Link>
              <button
                className="icon-button"
                aria-label="Изход"
                disabled={logout.isPending}
                onClick={() => logout.mutate(undefined)}
              >
                <LogOut />
              </button>
            </>
          ) : (
            <Link className="login-link" to="/login">
              Вход
            </Link>
          )}
          <button
            className="icon-button menu-button"
            onClick={() => setMenu(!menu)}
            aria-expanded={menu}
            aria-controls="more-menu"
            aria-label="Още страници"
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </div>
      {menu && (
        <nav id="more-menu" className="more-menu" aria-label="Още страници">
          <Link to="/about">За Курс</Link>
          <Link to="/directions">Направления</Link>
          <Link to="/second-dzi">Сравни втори ДЗИ</Link>
          {user?.role === 'student' && (
            <>
              <Link to="/profile">Профил с оценки</Link>
              <Link to="/classes">Моите класове</Link>
            </>
          )}
          {user && <Link to="/settings">Настройки</Link>}
          <Link to="/accuracy">Колко точни сме</Link>
          <Link to="/privacy">Поверителност</Link>
        </nav>
      )}
      <ErrorBox error={logout.error} />
    </header>
  );
}
