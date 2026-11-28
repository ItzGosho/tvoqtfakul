// Обща рамка на всяка страница: заглавна лента, съдържание, долно меню (телефон) и футър.
import { Outlet } from 'react-router-dom';
import { ErrorBox } from '../components/ui';
import { useSession } from '../lib/session';
import { Footer } from './Footer';
import { Header } from './Header';
import { usePageTitle, useRedirectOnUnauthorized } from './hooks';
import { navFor } from './navigation';
import { NavItemLink } from './NavItemLink';

export function Layout() {
  const { user, flags, error } = useSession();
  const nav = navFor(user, flags);
  useRedirectOnUnauthorized();
  usePageTitle();

  return (
    <>
      <a className="skip-link" href="#main">
        Към съдържанието
      </a>
      {flags?.demo_mode && (
        <div className="demo-banner">
          <span>Демо режим</span>
          <p>Разгледай възможностите на „Твоят факултет“.</p>
        </div>
      )}
      <Header nav={nav} />
      <main id="main" className="main-container">
        <ErrorBox error={error} />
        <Outlet />
      </main>
      <Footer />
      <nav className="bottom-nav" aria-label="Мобилна навигация">
        {nav.map((item) => (
          <NavItemLink key={item.to} item={item} iconSize={21} />
        ))}
      </nav>
    </>
  );
}
