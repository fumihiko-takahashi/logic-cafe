import { useEffect, useState } from 'preact/hooks';

// GitHub Pages で深いリンクが 404 にならないよう、ハッシュでページを切り替える
export const ZUKAN_VIEWS = ['top', 'trip', 'cities', 'menus', 'beans', 'card'] as const;
export type ZukanView = (typeof ZUKAN_VIEWS)[number];
const isZukanView = (v: string): v is ZukanView => (ZUKAN_VIEWS as readonly string[]).includes(v);

export type Route =
  | { name: 'home' }
  | { name: 'menu'; genre: string }
  | { name: 'play'; id: string }
  | { name: 'daily' }
  | { name: 'settings' }
  | { name: 'about' }
  | { name: 'zukan'; view: ZukanView; id?: string }
  | { name: 'notfound' };

export function parseHash(hash: string): Route {
  let parts: string[];
  try {
    parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    return { name: 'notfound' }; // 壊れた % エスケープ
  }
  const [head, arg] = parts;
  switch (head) {
    case undefined: return { name: 'home' };
    case 'menu': return arg ? { name: 'menu', genre: arg } : { name: 'notfound' };
    case 'play': return arg ? { name: 'play', id: arg } : { name: 'notfound' };
    case 'daily': return { name: 'daily' };
    case 'stamps': return { name: 'home' }; // スタンプカードのページはトップにまとめた（古いリンクはトップへ）
    case 'settings': return { name: 'settings' };
    case 'about': return { name: 'about' };
    case 'zukan': {
      const view = arg ?? 'top';
      if (!isZukanView(view)) return { name: 'notfound' };
      if (view === 'card') return parts[2] ? { name: 'zukan', view, id: parts[2] } : { name: 'notfound' };
      return { name: 'zukan', view };
    }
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
    // なくしたページのリンクは、アドレスもトップに書きかえる
    const fixOld = () => { if (/^#\/?stamps\/?$/.test(location.hash)) history.replaceState(null, '', '#/'); };
    fixOld();
    const on = () => {
      fixOld();
      setRoute(parseHash(location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
