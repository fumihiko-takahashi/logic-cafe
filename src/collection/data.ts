// 図鑑のデータ（文章と条件）。イラストは art.ts で、図鑑の画面を開いたときに読み込む。
// 街やメニューを足すときは、JSON に 1 件足して、同じ ID のイラストの SVG を置くだけでよい。
import regionsJson from '../data/collection/regions.json';
import citiesJson from '../data/collection/cities.json';
import menusJson from '../data/collection/menus.json';
import beansJson from '../data/collection/beans.json';
import type { GenreId, Roast } from '../puzzles/types';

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

/** 旅の出発地（最初の街を選ぶまでの「今いる場所」） */
export const HOME = { name: '東京', region: 'japan', lat: 35.68, lon: 139.76 };

export const regionById = new Map(REGIONS.map((r) => [r.id, r]));
export const cityById = new Map(CITIES.map((c) => [c.id, c]));
export const menuById = new Map(MENUS.map((m) => [m.id, m]));
export const beanById = new Map(BEANS.map((b) => [b.id, b]));

export type Series = 'city' | 'menu' | 'beans';
export const SERIES_NAME: Record<Series, string> = { city: '世界の街', menu: '世界のカフェメニュー', beans: '世界の豆' };

export function seriesOf(id: string): Series | null {
  if (cityById.has(id)) return 'city';
  if (menuById.has(id)) return 'menu';
  if (beanById.has(id)) return 'beans';
  return null;
}

export function cardName(id: string): string {
  return cityById.get(id)?.name ?? menuById.get(id)?.name ?? beanById.get(id)?.name ?? id;
}
