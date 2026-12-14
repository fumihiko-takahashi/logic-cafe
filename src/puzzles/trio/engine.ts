/**
 * 三枚の式：ピラミッドに並んだ 10 枚のタイルから 3 枚を順に選んで式を作り、目標の数になる組をすべて探す。
 * タイルには記号と数が書いてある。式は「1 枚目の数　2 枚目の記号と数　3 枚目の記号と数」（1 枚目の記号は使わない）。
 * かけ算・わり算を先に計算する。同じ 3 枚なら、並べ方が違っても 1 組と数える。
 */
import { mulberry32 } from '../../lib/random';
import { evaluate, exprText, type Op } from '../expr';
import type { Roast } from '../types';

export interface Tile { op: Op; n: number }

/** ピラミッドの段：上から 1・2・3・4 枚 */
export const ROW_SIZES = [1, 2, 3, 4];
export const TILE_COUNT = 10;

export interface Answer {
  /** 3 枚のタイル番号（小さい順）。組の見分けに使う */
  set: number[];
  /** 目標の数になる並べ方の一つ */
  order: number[];
}

export interface Puzzle { tiles: Tile[]; target: number; answers: Answer[] }

export const setKey = (set: readonly number[]) => set.slice().sort((a, b) => a - b).join(',');

/** 選んだ順のタイルでできる式の数と記号 */
export function exprOf(tiles: readonly Tile[], order: readonly number[]): { nums: number[]; ops: Op[] } {
  return { nums: order.map((i) => tiles[i].n), ops: order.slice(1).map((i) => tiles[i].op) };
}

export function valueOf(tiles: readonly Tile[], order: readonly number[]) {
  const { nums, ops } = exprOf(tiles, order);
  return evaluate(nums, ops);
}

export function textOf(tiles: readonly Tile[], order: readonly number[]): string {
  const { nums, ops } = exprOf(tiles, order);
  return exprText(nums, ops);
}

const PERMS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];

/** 目標の数ごとに、そうなる組（並べ方の一例つき）を集める。整数になる値だけ */
export function answersByTarget(tiles: readonly Tile[]): Map<number, Answer[]> {
  const map = new Map<number, Answer[]>();
  for (let a = 0; a < TILE_COUNT; a++) for (let b = a + 1; b < TILE_COUNT; b++) for (let c = b + 1; c < TILE_COUNT; c++) {
    const set = [a, b, c];
    const seen = new Set<number>();
    for (const p of PERMS) {
      const order = p.map((k) => set[k]);
      const v = valueOf(tiles, order);
      if (!v || v.d !== 1 || seen.has(v.n)) continue;
      seen.add(v.n);
      const list = map.get(v.n) ?? [];
      list.push({ set, order });
      map.set(v.n, list);
    }
  }
  return map;
}

export function answersFor(tiles: readonly Tile[], target: number): Answer[] {
  return answersByTarget(tiles).get(target) ?? [];
}

interface Spec { ops: Op[]; count: [number, number]; target: [number, number] }
export const SPEC: Record<Roast, Spec> = {
  light: { ops: ['+', '-'], count: [2, 3], target: [5, 20] },
  medium: { ops: ['+', '-', '×'], count: [3, 4], target: [10, 40] },
  dark: { ops: ['+', '-', '×', '÷'], count: [4, 5], target: [10, 60] },
};

/** 目標になる並べ方の式（表示）を、組ごとにすべて出す */
export function textsOf(tiles: readonly Tile[], a: Answer, target: number): string[] {
  return PERMS.map((p) => p.map((k) => a.set[k])).filter((o) => {
    const v = valueOf(tiles, o);
    return v && v.d === 1 && v.n === target;
  }).map((o) => textOf(tiles, o));
}

/** どの式を見ても、どの組か一つに決まる（違う組が同じ式に見えない） */
export function distinguishable(tiles: readonly Tile[], list: readonly Answer[], target: number): boolean {
  const seen = new Set<string>();
  for (const a of list) {
    const mine = new Set(textsOf(tiles, a, target));
    for (const t of mine) {
      if (seen.has(t)) return false;
    }
    mine.forEach((t) => seen.add(t));
  }
  return true;
}

/** むずかしいでは、わり算を使う組が少なくとも 1 つある目標を選ぶ */
const usesDivision = (tiles: readonly Tile[], a: Answer) => a.order.slice(1).some((i) => tiles[i].op === '÷');

export function generate(roast: Roast, seed: number): Puzzle {
  const spec = SPEC[roast];
  const rng = mulberry32((seed ^ 0x7472696f) >>> 0);
  for (let attempt = 0; ; attempt++) {
    const tiles: Tile[] = Array.from({ length: TILE_COUNT }, () => ({
      op: spec.ops[Math.floor(rng() * spec.ops.length)],
      n: 1 + Math.floor(rng() * 9),
    }));
    // 記号と数が同じタイルは置かない（見つけた式が見分けられなくなる）
    if (new Set(tiles.map((t) => t.op + t.n)).size < TILE_COUNT) continue;
    // どの記号も 2 枚以上ある盤面にする（偏りすぎると単調になる）
    if (spec.ops.some((op) => tiles.filter((t) => t.op === op).length < 2)) continue;
    const pool: number[] = [];
    for (const [t, list] of answersByTarget(tiles)) {
      if (t < spec.target[0] || t > spec.target[1]) continue;
      if (list.length < spec.count[0] || list.length > spec.count[1]) continue;
      if (roast === 'dark' && !list.some((a) => usesDivision(tiles, a))) continue;
      // 1 枚目の記号は使わないので、違う組が同じ式に見えることがある。見分けられる目標だけにする
      if (!distinguishable(tiles, list, t)) continue;
      pool.push(t);
    }
    if (!pool.length) continue;
    pool.sort((a, b) => a - b);
    const target = pool[Math.floor(rng() * pool.length)];
    return { tiles, target, answers: answersFor(tiles, target) };
  }
}
