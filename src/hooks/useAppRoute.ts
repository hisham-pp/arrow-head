import { useCallback, useEffect, useRef, useState } from 'react';

export type AppPage = 'home' | 'play';

function parseLocation(): AppPage {
  if (typeof window === 'undefined') return 'home';
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  return path === '/play' ? 'play' : 'home';
}

export function useAppRoute(onPopPage?: (page: AppPage) => void) {
  const [page, setPage] = useState<AppPage>(parseLocation);
  const onPopRef = useRef(onPopPage);

  useEffect(() => {
    onPopRef.current = onPopPage;
  }, [onPopPage]);

  useEffect(() => {
    const onPopState = () => {
      const next = parseLocation();
      setPage(next);
      onPopRef.current?.(next);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateHome = useCallback(() => {
    if (window.location.pathname !== '/') {
      window.history.pushState(null, '', '/');
    }
    setPage('home');
  }, []);

  const navigatePlay = useCallback(() => {
    if (window.location.pathname !== '/play') {
      window.history.pushState(null, '', '/play');
    }
    setPage('play');
  }, []);

  return {
    page,
    navigateHome,
    navigatePlay,
  } as const;
}
