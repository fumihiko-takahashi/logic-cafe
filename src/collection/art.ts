// 図鑑のイラスト（SVG の断片）。図鑑の画面からだけ読み込むので、トップやプレイ画面は軽いまま。
import { beanArt } from '../data/collection/beans-art';
import { beanById } from './data';

const cityArt = import.meta.glob('../data/collection/city-art/*.svg', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
const menuArt = import.meta.glob('../data/collection/menu-art/*.svg', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;

const byId = (files: Record<string, string>) =>
  new Map(Object.entries(files).map(([path, svg]) => [path.replace(/^.*\/(.+)\.svg$/, '$1'), svg.replace(/<!--[\s\S]*?-->/g, '')]));
const CITY = byId(cityArt);
const MENU = byId(menuArt);

/** カードのイラスト。見つからないときは空の台紙 */
export function artOf(id: string): string {
  const b = beanById.get(id);
  if (b) {
    const art: 'light' | 'medium' | 'dark' = b.roast;
    return beanArt({ id: b.id, label: b.label, accent: b.accent, roast: art });
  }
  return CITY.get(id) ?? MENU.get(id) ?? '';
}
