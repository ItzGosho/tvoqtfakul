import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { queryClient } from '../lib/query';

const darkQuery = '(prefers-color-scheme: dark)';

/** Светъл/тъмен режим: следва системата, докато потребителят не превключи сам. */
export function useTheme() {
  const [dark, setDark] = useState(() => window.matchMedia(darkQuery).matches);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }, [dark]);
  useEffect(() => {
    const media = window.matchMedia(darkQuery);
    const listener = () => setDark(media.matches);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, []);
  return { dark, toggle: () => setDark((d) => !d) };
}

/** При смяна на страницата: скрол горе и фокус върху h1 (за екранни четци). */
export function usePageChange(onChange: () => void) {
  const { pathname } = useLocation();
  useEffect(() => {
    onChange();
    window.scrollTo(0, 0);
    requestAnimationFrame(() => {
      const heading = document.querySelector('h1');
      if (!heading) return;
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    });
  }, [pathname]);
}

/** Заглавието на таба следва h1 на страницата, включително когато h1 се появи след зареждане на данните. */
export function usePageTitle() {
  useEffect(() => {
    const update = () => {
      const heading = document.querySelector('main h1') as HTMLElement | null;
      if (!heading) return;
      const text = (heading.innerText || heading.textContent || '').replace(/\s+/g, ' ').trim();
      const title = text ? `${text} · Твоят факултет` : 'Твоят факултет';
      if (document.title !== title) document.title = title;
    };
    const observer = new MutationObserver(update);
    observer.observe(document.body, { subtree: true, childList: true, characterData: true });
    update();
    return () => observer.disconnect();
  }, []);
}

/** Изчиства кеша и връща „никой не е влязъл“. */
export function forgetSession() {
  queryClient.clear();
  queryClient.setQueryData(['/api/auth/me'], { user: null });
}

/** Когато сесията изтече (401 от api.ts), води към входа и връща обратно след това. */
export function useRedirectOnUnauthorized() {
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const listener = () => {
      forgetSession();
      navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`, { replace: true });
    };
    window.addEventListener('tvoqtfakul:unauthorized', listener);
    return () => window.removeEventListener('tvoqtfakul:unauthorized', listener);
  }, [navigate, location]);
}
