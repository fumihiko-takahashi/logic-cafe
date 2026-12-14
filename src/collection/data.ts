// 図鑑のデータ（文章と条件）。イラストは art.ts で、図鑑の画面を開いたときに読み込む。
// 街やメニューを足すときは、JSON に 1 件足して、同じ ID のイラストの SVG を置くだけでよい。
import regionsJson from '../data/collection/regions.json';
import citiesJson from '../data/collection/cities.json';
import menusJson from '../data/collection/menus.json';
import beansJson from '../data/collection/beans.json';
import { ROAST_LABEL, type GenreId, type Roast } from '../puzzles/types';
import { genreName, getGenre } from '../puzzles/registry';
import { formatJaDate } from '../lib/date';

export interface Region {
  id: string;
  prefix: string;
  name: string;
  lat: number;
  lon: number;
}

export interface City {
  id: string;
  name: string;
  country: string;
  region: string;
  lat: number;
  lon: number;
  description: string;
}

export interface MenuItem {
  id: string;
  region: string;
  order: number;
  name: string;
  note: string;
}

export interface BeanCard {
  id: string;
  name: string;
  origin: string;
  genre: GenreId;
  roast: Roast;
  tier: number;
  label: string;
  accent: string;
  note: string;
}

export const REGIONS = regionsJson as Region[];
export const CITIES = citiesJson as City[];
export const MENUS = [...(menusJson as MenuItem[])].sort((a, b) =>
  a.region === b.region ? a.order - b.order : REGIONS.findIndex((r) => r.id === a.region) - REGIONS.findIndex((r) => r.id === b.region),
);
export const BEANS = beansJson as BeanCard[];
export const BEAN_TIERS = [3, 10, 20] as const;

export const regionById = new Map(REGIONS.map((r) => [r.id, r]));

/** 旅の出発地（最初の街を選ぶまでの「今いる場所」）。座標は japan 地域のもの */
const japan = regionById.get('japan')!;
export const HOME = { id: 'tokyo', name: '東京', region: japan.id, lat: japan.lat, lon: japan.lon };

export const cityById = new Map(CITIES.map((c) => [c.id, c]));
export const menuById = new Map(MENUS.map((m) => [m.id, m]));
export const beanById = new Map(BEANS.map((b) => [b.id, b]));
/** 遊べるパズルの豆か（終わりにしたパズルの豆は、手に入れたものだけを見せる） */
export const isActiveBean = (b: BeanCard) => !!getGenre(b.genre);
/** 旅のノートに出す豆の数：遊べるパズルの豆と、手に入れた終わりのパズルの豆 */
export const beanTotal = (owned: Set<string>) => BEANS.filter((b) => isActiveBean(b) || owned.has(b.id)).length;

export type Series = 'city' | 'menu' | 'beans';
export const SERIES_NAME: Record<Series, string> = { city: '世界の街', menu: '世界のカフェメニュー', beans: '世界の豆' };

/** カード一覧ページのパス */
export const SERIES_ROUTE: Record<Series, string> = { city: 'zukan/cities', menu: 'zukan/menus', beans: 'zukan/beans' };

export function seriesOf(id: string): Series | null {
  if (cityById.has(id)) return 'city';
  if (menuById.has(id)) return 'menu';
  if (beanById.has(id)) return 'beans';
  return null;
}

export function cardName(id: string): string {
  return cityById.get(id)?.name ?? menuById.get(id)?.name ?? beanById.get(id)?.name ?? id;
}

/** カード詳細ページの文章。持っていない ID や未知の ID は null */
export function cardDetail(id: string, date?: string): { title: string; sub: string; body: string } | null {
  const d = date ? formatJaDate(date) : '';
  const c = cityById.get(id);
  if (c) return { title: c.name, sub: `${c.country}・旅した日 ${d}`, body: c.description };
  const m = menuById.get(id);
  if (m) return { title: m.name, sub: `${regionById.get(m.region)?.name ?? ''}・${d}`, body: m.note };
  const b = beanById.get(id);
  if (b) {
    return { title: b.name, sub: `${b.origin}・${d}`, body: `${b.note}\n\n${genreName(b.genre)}の「${ROAST_LABEL[b.roast]}」を ${b.tier} 問解いて手に入れました。` };
  }
  return null;
}
