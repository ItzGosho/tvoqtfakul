// Обща рамка на всяка страница: заглавна лента, съдържание, долно меню (телефон) и футър.
import { NavLink, Outlet } from 'react-router-dom';
import { ErrorBox } from '../components/ui';
import { useSession } from '../lib/session';
import { Footer } from './Footer';
import { Header } from './Header';
import { useRedirectOnUnauthorized } from './hooks';
import { navFor } from './navigation';

export function Layout() {
  const { user, flags, error } = useSession();
  const nav = navFor(user, flags);
  useRedirectOnUnauthorized();

  return (
    <>
      <a className="skip-link" href="#main">
        Към съдържанието
      </a>
      {flags?.demo_mode && (
        <div className="demo-banner">
          <span>Демо режим</span>
          <p>Разгледай възможностите на Курс.</p>
        </div>
      )}
      <Header nav={nav} />
      <main id="main" className="main-container">
        <ErrorBox error={error} />
        <Outlet />
      </main>
      <Footer />
      <nav className="bottom-nav" aria-label="Мобилна навигация">
        {nav.map(({ to, label, Icon }) => (
          <NavLink key={to} to={to} end={to === '/admin'}>
            <Icon size={21} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </>
  );
}
