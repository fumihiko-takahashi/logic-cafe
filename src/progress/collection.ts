// 解答ログと旅程から、図鑑で持っているカードを計算する。保存はせず、毎回ここで求める。
// 決まり（設計書 7 章）
// - 世界の街：スタンプカードが 1 枚埋まるごとに「旅のきっぷ」が 1 枚。地図で行き先を選ぶと、その街のカードになる
// - 世界のカフェメニュー：各スタンプカードの 5 個目で 1 枚。今いる街の地域のメニューから、決まった順に
//   （1 枚目のカードの 5 個目は出発地の日本。2 枚目以降は、その前に選んだ街の地域。まだ選んでいなければ、選ぶまで待つ）
//   地域のメニューを集め終えていたら近い地域から。すべて集め終えていたら「お預かり」になり、追加されたときに受け取れる
// - 世界の豆：ジャンル × 難しさごとに、初めて解いた問題が 3 / 10 / 20 問になったとき
import { distanceKm } from '../lib/geo';
import { BEANS, BEAN_TIERS, CITIES, HOME, MENUS, REGIONS, cityById, regionById, type City } from '../collection/data';
import { STAMPS_PER_CARD, type Stamp } from './rules';
import type { Genre, GenreId, Roast } from '../puzzles/types';

export const MENU_STAMP = 5;

export interface Owned {
  id: string;
  date: string;
}

export interface CollectionState {
  /** 訪れた街（旅した順） */
  cities: Owned[];
  /** まだ使っていない旅のきっぷ（行き先を選べる回数） */
  tickets: number;
  /** 今いる場所 */
  here: { lat: number; lon: number; region: string; cityId: string | null; name: string };
  menus: Owned[];
  /** 行き先を選ぶと受け取れるメニューの枚数 */
  menusWaiting: number;
  /** 出ているメニューを集め終えたため、お預かりしている枚数 */
  menusHeld: number;
  beans: Owned[];
  /** ジャンル × 難しさごとの、初めて解いた問題の数 */
  solvedBy: Record<string, number>;
  /** 持っているカードの ID */
  owned: Set<string>;
}

export const comboKey = (genre: GenreId, roast: Roast) => `${genre}:${roast}`;

const ROASTS: Roast[] = ['light', 'medium', 'dark'];

/**
 * トップに出す、ジャンルごとの進み具合（0〜100 の整数）。
 * 難しさごとに、豆がそろう 20 問までを数える。手作りの問題だけのジャンルで 20 問に満たないときは、その問題数まで
 */
export function genreProgress(genre: Pick<Genre, 'id' | 'list' | 'generator'>, solvedBy: Record<string, number>): number {
  const top = BEAN_TIERS[BEAN_TIERS.length - 1];
  let got = 0, need = 0;
  for (const r of ROASTS) {
    const goal = genre.generator ? top : Math.min(top, genre.list?.(r).length ?? 0);
    need += goal;
    got += Math.min(goal, solvedBy[comboKey(genre.id, r)] ?? 0);
  }
  if (!need) return 0;
  // 少しでも解いていれば 1% 以上、すべてそろうまでは 99% 以下にする
  const pct = Math.round((got / need) * 100);
  return got === 0 ? 0 : got === need ? 100 : Math.min(99, Math.max(1, pct));
}

/** journey に入っている、実在する街だけを順に取り出す（データから消えた街は飛ばす） */
function validJourney(journey: string[]): City[] {
  const seen = new Set<string>();
  const out: City[] = [];
  for (const id of journey) {
    const c = cityById.get(id);
    if (c && !seen.has(id)) {
      seen.add(id);
      out.push(c);
    }
  }
  return out;
}

export function collectionState(all: Stamp[], journey: string[]): CollectionState {
  const completed = Math.floor(all.length / STAMPS_PER_CARD);
  const trip = validJourney(journey).slice(0, completed);
  const cities: Owned[] = trip.map((c, i) => ({ id: c.id, date: all[(i + 1) * STAMPS_PER_CARD - 1].date }));
  const last = trip[trip.length - 1];
  const here = last
    ? { lat: last.lat, lon: last.lon, region: last.region, cityId: last.id, name: last.name }
    : { lat: HOME.lat, lon: HOME.lon, region: HOME.region, cityId: null, name: HOME.name };

  // カフェメニュー
  const menus: Owned[] = [];
  const have = new Set<string>();
  let menusWaiting = 0;
  let menusHeld = 0;
  const milestones = all.length >= MENU_STAMP ? Math.floor((all.length - MENU_STAMP) / STAMPS_PER_CARD) + 1 : 0;
  for (let k = 0; k < milestones; k++) {
    const region = k === 0 ? HOME.region : trip[k - 1]?.region;
    if (!region) {
      menusWaiting++;
      continue;
    }
    const item = pickMenu(region, have);
    if (!item) {
      menusHeld++;
      continue;
    }
    have.add(item);
    menus.push({ id: item, date: all[k * STAMPS_PER_CARD + MENU_STAMP - 1].date });
  }

  // 世界の豆
  const solvedBy: Record<string, number> = {};
  const beans: Owned[] = [];
  const reached = new Map<string, string>(); // `${combo}:${n}` → 日付
  for (const s of all) {
    const key = comboKey(s.genre, s.roast);
    const n = (solvedBy[key] ?? 0) + 1;
    solvedBy[key] = n;
    reached.set(`${key}:${n}`, s.date);
  }
  for (const b of BEANS) {
    const date = reached.get(`${comboKey(b.genre, b.roast)}:${b.tier}`);
    if (date) beans.push({ id: b.id, date });
  }
  beans.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  const owned = new Set<string>([...cities, ...menus, ...beans].map((o) => o.id));
  return {
    cities,
    tickets: Math.max(0, completed - trip.length),
    here,
    menus,
    menusWaiting,
    menusHeld,
    beans,
    solvedBy,
    owned,
  };
}

/** 行き先に cityId を選んだときに受け取るメニュー（行き先を選ぶまで待っていた分） */
export function arrivalMenus(all: Stamp[], journey: string[], cityId: string): string[] {
  const before = new Set(collectionState(all, journey).menus.map((m) => m.id));
  return collectionState(all, [...journey, cityId]).menus.map((m) => m.id).filter((id) => !before.has(id));
}

/** その地域で次に手に入るメニュー。集め終えていたら近い地域から */
export function pickMenu(region: string, have: Set<string>): string | null {
  const origin = regionById.get(region);
  if (!origin) return null;
  const byDistance = [...REGIONS].sort((a, b) => distanceKm(origin, a) - distanceKm(origin, b));
  for (const r of byDistance) {
    const next = MENUS.find((m) => m.region === r.id && !have.has(m.id));
    if (next) return next.id;
  }
  return null;
}

/** 次の行き先の候補：今いる場所から近い、まだ訪れていない街を 3 つ */
export function tripCandidates(state: CollectionState, n = 3): City[] {
  return unvisitedCities(state)
    .sort((a, b) => distanceKm(state.here, a) - distanceKm(state.here, b))
    .slice(0, n);
}

export function unvisitedCities(state: CollectionState): City[] {
  return CITIES.filter((c) => !state.owned.has(c.id));
}

/** 地域のメニューをすべて集めたか */
export function regionComplete(region: string, owned: Set<string>): boolean {
  const items = MENUS.filter((m) => m.region === region);
  return items.length > 0 && items.every((m) => owned.has(m.id));
}
