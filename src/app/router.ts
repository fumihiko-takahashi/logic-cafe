import { useEffect, useState } from 'preact/hooks';

// GitHub Pages で深いリンクが 404 にならないよう、ハッシュでページを切り替える
export type Route =
  | { name: 'home' }
  | { name: 'menu'; genre: string }
  | { name: 'play'; id: string }
  | { name: 'daily' }
  | { name: 'stamps' }
  | { name: 'settings' }
  | { name: 'about' }
  | { name: 'notfound' };

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const [head, arg] = parts;
  switch (head) {
    case undefined: return { name: 'home' };
    case 'menu': return arg ? { name: 'menu', genre: arg } : { name: 'notfound' };
    case 'play': return arg ? { name: 'play', id: arg } : { name: 'notfound' };
    case 'daily': return { name: 'daily' };
    case 'stamps': return { name: 'stamps' };
    case 'settings': return { name: 'settings' };
    case 'about': return { name: 'about' };
    default: return { name: 'notfound' };
  }
}

export const link = (path = '') => `#/${path}`;

export function navigate(path: string): void {
  location.hash = link(path);
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parseHash(location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
