import { describe, expect, it } from 'vitest';
import { BEANS, BEAN_TIERS, CITIES, HOME, MENUS, REGIONS, SERIES_ROUTE, beanTotal, cardDetail, menuById } from '../src/collection/data';
import { arrivalMenus, collectionState, genreProgress, pickMenu, tripCandidates } from '../src/progress/collection';
import { stamps } from '../src/progress/rules';
import { GENRES, RETIRED } from '../src/puzzles/registry';
import type { SolveRecord } from '../src/store/storage';
import type { GenreId, Roast } from '../src/puzzles/types';

const solve = (i: number, genre: GenreId = 'nanpure', roast: Roast = 'medium'): SolveRecord => ({
  puzzleId: `p${i}`, genre, roast, date: `2026-12-${String((i % 28) + 1).padStart(2, '0')}`, hintsUsed: 0, daily: false,
});
const solves = (n: number, genre?: GenreId, roast?: Roast) => Array.from({ length: n }, (_, i) => solve(i, genre, roast));
const state = (n: number, journey: string[] = []) => collectionState(stamps(solves(n)), journey);

describe('図鑑のデータ', () => {
  const files = {
    city: Object.keys(import.meta.glob('../src/data/collection/city-art/*.svg')),
    menu: Object.keys(import.meta.glob('../src/data/collection/menu-art/*.svg')),
  };
  const dir = (kind: 'city' | 'menu') => files[kind].map((f) => f.replace(/^.*\/(.+)\.svg$/, '$1'));

  it('街は 30 か所、ID が重複せず、地域とイラストがある', () => {
    expect(CITIES.length).toBeGreaterThanOrEqual(30);
    expect(new Set(CITIES.map((c) => c.id)).size).toBe(CITIES.length);
    const arts = dir('city');
    for (const c of CITIES) {
      expect(REGIONS.some((r) => r.id === c.region), c.id).toBe(true);
      expect(arts, c.id).toContain(c.id);
      expect(c.description.length, c.id).toBeGreaterThan(100);
    }
  });

  it('メニューは 120 枚、地域ごとに 1 から順に並び、イラストがある', () => {
    expect(MENUS.length).toBeGreaterThanOrEqual(120);
    expect(new Set(MENUS.map((m) => m.id)).size).toBe(MENUS.length);
    const arts = dir('menu');
    for (const r of REGIONS) {
      const orders = MENUS.filter((m) => m.region === r.id).map((m) => m.order);
      expect(orders, r.id).toEqual(orders.map((_, i) => i + 1));
      expect(orders.length, r.id).toBeGreaterThan(0);
    }
    for (const m of MENUS) {
      expect(arts, m.id).toContain(m.id);
      expect(m.id.startsWith(REGIONS.find((r) => r.id === m.region)!.prefix + '-'), m.id).toBe(true);
    }
  });

  it('豆はジャンル × 難しさ × 段階ごとにちょうど 1 枚', () => {
    expect(BEANS).toHaveLength((GENRES.length + RETIRED.length) * 3 * BEAN_TIERS.length);
    expect(new Set(BEANS.map((b) => b.id)).size).toBe(BEANS.length);
    for (const g of [...GENRES, ...RETIRED]) for (const r of ['light', 'medium', 'dark']) for (const t of BEAN_TIERS) {
      expect(BEANS.filter((b) => b.genre === g.id && b.roast === r && b.tier === t), `${g.id} ${r} ${t}`).toHaveLength(1);
    }
  });

  it('終わりにしたパズルの豆は、手に入れたものだけを数に入れ、手に入れた記録は残る', () => {
    const active = GENRES.length * 3 * BEAN_TIERS.length;
    expect(beanTotal(new Set())).toBe(active);
    const s = collectionState(stamps(solves(3, 'balance', 'light')), []);
    const b = BEANS.find((x) => x.genre === 'balance' && x.roast === 'light' && x.tier === 3)!;
    expect(s.beans.map((x) => x.id)).toEqual([b.id]);
    expect(beanTotal(s.owned)).toBe(active + 1);
    expect(cardDetail(b.id, '2026-12-14')!.body).toContain('天秤の「やさしい」');
  });

  it('図鑑の ID はシリーズをまたいでも重複しない', () => {
    const ids = [...CITIES, ...MENUS, ...BEANS].map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('世界の街', () => {
  it('行き先を選んだときに、待っていたメニューを受け取る', () => {
    // 15 個：1 枚目の 5 個目（日本）と、2 枚目の 5 個目（行き先を選ぶまで待つ）
    expect(state(15).menusWaiting).toBe(1);
    const got = arrivalMenus(stamps(solves(15)), [], 'vienna');
    expect(got).toHaveLength(1);
    expect(menuById.get(got[0])!.region).toBe('austria');
    // 待っている分がなければ、何も受け取らない
    expect(arrivalMenus(stamps(solves(10)), [], 'vienna')).toEqual([]);
  });

  it('スタンプカードが埋まるまでは旅に出られない', () => {
    expect(state(9).tickets).toBe(0);
    expect(state(10).tickets).toBe(1);
    expect(state(25).tickets).toBe(2);
  });

  it('行き先を選ぶと、その街のカードになり、今いる場所が変わる', () => {
    const s = state(10, ['vienna']);
    expect(s.cities.map((c) => c.id)).toEqual(['vienna']);
    expect(s.cities[0].date).toBe(solve(9).date);
    expect(s.tickets).toBe(0);
    expect(s.here.cityId).toBe('vienna');
  });

  it('きっぷより多い旅程は数えない（読み込んだデータが食い違っても壊れない）', () => {
    const s = state(10, ['vienna', 'paris']);
    expect(s.cities.map((c) => c.id)).toEqual(['vienna']);
  });

  it('候補は今いる場所から近い順の 3 つで、訪れた街は含まない', () => {
    const s = state(20, ['vienna']);
    const c = tripCandidates(s).map((x) => x.id);
    expect(c).toHaveLength(3);
    expect(c).not.toContain('vienna');
    expect(c).toContain('budapest');
  });

  it('出発地は東京で、最初の候補は近くの街', () => {
    expect(tripCandidates(state(10)).map((x) => x.id)).toContain('kyoto');
  });
});

describe('世界のカフェメニュー', () => {
  it('1 枚目のカードの 5 個目で、出発地（日本）の 1 番目のメニュー', () => {
    expect(state(4).menus).toHaveLength(0);
    const s = state(5);
    expect(s.menus.map((m) => m.id)).toEqual([MENUS.find((m) => m.region === 'japan' && m.order === 1)!.id]);
  });

  it('2 枚目以降は、その前に選んだ街の地域から。選ぶまでは待つ', () => {
    expect(state(15).menusWaiting).toBe(1);
    const s = state(15, ['vienna']);
    expect(s.menusWaiting).toBe(0);
    expect(menuById.get(s.menus[1].id)!.region).toBe('austria');
    expect(menuById.get(s.menus[1].id)!.order).toBe(1);
  });

  it('同じ地域なら決まった順に続く', () => {
    const s = state(25, ['vienna', 'budapest']);
    expect(s.menus.slice(1).map((m) => menuById.get(m.id)!.order)).toEqual([1, 2]);
  });

  it('地域を集め終えたら近い地域から。すべて集めたら null（お預かり）', () => {
    const japan = new Set(MENUS.filter((m) => m.region === 'japan').map((m) => m.id));
    const next = pickMenu('japan', japan)!;
    expect(menuById.get(next)!.region).not.toBe('japan');
    expect(['korea']).toContain(menuById.get(next)!.region);
    expect(pickMenu('japan', new Set(MENUS.map((m) => m.id)))).toBeNull();
  });
});

describe('世界の豆', () => {
  it('ジャンル × 難しさごとに 3 問で 1 枚目', () => {
    const s = collectionState(stamps(solves(3, 'deduction', 'dark')), []);
    const b = BEANS.find((x) => x.genre === 'deduction' && x.roast === 'dark' && x.tier === 3)!;
    expect(s.beans.map((x) => x.id)).toEqual([b.id]);
    expect(s.solvedBy['deduction:dark']).toBe(3);
  });

  it('別の組み合わせの問題は数に入らない', () => {
    const mixed = [...solves(2, 'deduction', 'dark'), solve(100, 'deduction', 'light')];
    expect(collectionState(stamps(mixed), []).beans).toHaveLength(0);
  });

  it('解き直しは数えない', () => {
    const again = [solve(1, 'insight', 'light'), solve(1, 'insight', 'light'), solve(1, 'insight', 'light')];
    expect(collectionState(stamps(again), []).solvedBy['insight:light']).toBe(1);
  });
});

describe('カード詳細と出発地', () => {
  it('cardDetail は街・メニュー・豆の文章を返し、未知の ID は null', () => {
    const c = CITIES[0];
    expect(cardDetail(c.id, '2026-12-01')?.title).toBe(c.name);
    expect(cardDetail(c.id)?.body).toBe(c.description);
    const m = MENUS[0];
    expect(cardDetail(m.id)?.body).toBe(m.note);
    const b = BEANS[0];
    expect(cardDetail(b.id)?.body).toContain(`${b.tier} 問解いて手に入れました。`);
    expect(cardDetail('nope')).toBeNull();
  });
  it('SERIES_ROUTE は全シリーズにある', () => {
    expect(Object.keys(SERIES_ROUTE).sort()).toEqual(['beans', 'city', 'menu']);
  });
  it('HOME は japan 地域の座標', () => {
    const j = REGIONS.find((r) => r.id === 'japan')!;
    expect([HOME.lat, HOME.lon]).toEqual([j.lat, j.lon]);
  });
});

describe('トップの進み具合', () => {
  const gen = GENRES.find((g) => g.id === 'nanpure')!;
  const hand = GENRES.find((g) => !g.generator && g.list)!;
  it('自動生成のジャンルは、難しさごとに 20 問までを数える', () => {
    expect(genreProgress(gen, {})).toBe(0);
    expect(genreProgress(gen, { 'nanpure:light': 1 })).toBe(2);
    expect(genreProgress(gen, { 'nanpure:light': 30, 'nanpure:medium': 20 })).toBe(67);
    expect(genreProgress(gen, { 'nanpure:light': 20, 'nanpure:medium': 20, 'nanpure:dark': 19 })).toBe(98);
    expect(genreProgress(gen, { 'nanpure:light': 20, 'nanpure:medium': 20, 'nanpure:dark': 20 })).toBe(100);
  });
  it('手作りだけのジャンルは、問題を全部解けば 100%', () => {
    const all = Object.fromEntries((['light', 'medium', 'dark'] as Roast[]).map((r) => [`${hand.id}:${r}`, hand.list!(r).length]));
    expect(genreProgress(hand, all)).toBe(100);
  });
});
