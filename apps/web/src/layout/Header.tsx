import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Compass, LogOut, Menu, Moon, Sun, X } from '../components/icons';
import { ErrorBox } from '../components/ui';
import { api } from '../lib/api';
import { useMutation } from '../lib/query';
import { useSession } from '../lib/session';
import { forgetSession, usePageChange, useTheme } from './hooks';
import { linkGroups, type NavItem } from './navigation';
import { NavItemLink } from './NavItemLink';

export function Header({ nav }: { nav: NavItem[] }) {
  const { user } = useSession();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const theme = useTheme();
  const [menu, setMenu] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  usePageChange(() => setMenu(false));
  // Escape затваря менюто „Още“ и връща фокуса на бутона, който го отвори.
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setMenu(false);
      menuButton.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menu]);
  const logout = useMutation({
    mutationFn: () => api('POST', '/api/auth/logout'),
    onSuccess: () => {
      forgetSession();
      navigate('/');
    },
  });

  return (
    <header className="site-header">
      <div className="header-inner">
        <Link to="/" className="brand" aria-label="Твоят факултет — начало">
          <Compass size={29} />
          <span>
            твоят факултет<span className="brand-period">.</span>
          </span>
        </Link>
        <nav className="desktop-nav" aria-label="Основна навигация">
          {nav.map((item) => (
            <NavItemLink key={item.to} item={item} iconSize={17} />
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
            ref={menuButton}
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
          {linkGroups(user).map((g) => (
            <div className="menu-group" key={g.title}>
              <h2>{g.title}</h2>
              {g.links.map((l) => (
                <Link key={l.to} to={l.to} aria-current={pathname === l.to ? 'page' : undefined}>
                  {l.label}
                </Link>
              ))}
            </div>
          ))}
        </nav>
      )}
      <ErrorBox error={logout.error} />
    </header>
  );
}
