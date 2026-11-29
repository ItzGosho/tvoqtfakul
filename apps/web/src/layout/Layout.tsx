// Обща рамка на всяка страница: заглавна лента, съдържание, долно меню (телефон) и футър.
import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useSession } from '../lib/session';
import { Footer } from './Footer';
import { Header } from './Header';
import { usePageTitle, useRedirectOnUnauthorized } from './hooks';
import { navFor } from './navigation';
import { NavItemLink } from './NavItemLink';

// На началната страница долната лента чака, докато трите входа (#start) излязат от екрана.
function useHeroInView() {
  const { pathname } = useLocation();
  const [inView, setInView] = useState(pathname === '/');
  useEffect(() => {
    const hero = pathname === '/' ? document.getElementById('start') : null;
    if (!hero || typeof IntersectionObserver === 'undefined') {
      setInView(false);
      return;
    }
    const observer = new IntersectionObserver((entries) => setInView(entries.some((e) => e.isIntersecting)), {
      rootMargin: '0px 0px -40% 0px',
    });
    observer.observe(hero);
    return () => observer.disconnect();
  }, [pathname]);
  return inView;
}

// Грешка при проверката на сесията не се показва тук: публичните страници работят и без нея,
// а защитените (Protected) я показват на български с „Опитай отново“.
export function Layout() {
  const { user, flags } = useSession();
  const heroInView = useHeroInView();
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
        <Outlet />
      </main>
      <Footer />
      <nav className="bottom-nav" aria-label="Мобилна навигация" data-hidden={heroInView || undefined}>
        {nav.map((item) => (
          <NavItemLink key={item.to} item={item} iconSize={21} />
        ))}
      </nav>
    </>
  );
}
