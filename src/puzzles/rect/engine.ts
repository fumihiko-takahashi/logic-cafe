/**
 * 長方形の和：数の並んだマス目から、合計が目標の数になる長方形（2 マス以上）をすべて見つける。
 */
import { mulberry32 } from '../../lib/random';
import type { Roast } from '../types';

/** 長方形（上の行・左の列・下の行・右の列。端を含む） */
export interface Rect { r0: number; c0: number; r1: number; c1: number }

export const rectKey = (x: Rect) => `${x.r0},${x.c0},${x.r1},${x.c1}`;
export const cellsOf = (x: Rect) => (x.r1 - x.r0 + 1) * (x.c1 - x.c0 + 1);

/** 2 つの角のマスから長方形を作る（角の順はどちらでもよい） */
export function rectFrom(n: number, a: number, b: number): Rect {
  const ra = Math.floor(a / n), ca = a % n, rb = Math.floor(b / n), cb = b % n;
  return { r0: Math.min(ra, rb), c0: Math.min(ca, cb), r1: Math.max(ra, rb), c1: Math.max(ca, cb) };
}

export const inRect = (x: Rect, r: number, c: number) => r >= x.r0 && r <= x.r1 && c >= x.c0 && c <= x.c1;

export function sumOf(n: number, nums: readonly number[], x: Rect): number {
  let s = 0;
  for (let r = x.r0; r <= x.r1; r++) for (let c = x.c0; c <= x.c1; c++) s += nums[r * n + c];
  return s;
}

/** 2 マス以上のすべての長方形 */
export function allRects(n: number): Rect[] {
  const out: Rect[] = [];
  for (let r0 = 0; r0 < n; r0++) for (let r1 = r0; r1 < n; r1++) for (let c0 = 0; c0 < n; c0++) for (let c1 = c0; c1 < n; c1++) {
    const x = { r0, c0, r1, c1 };
    if (cellsOf(x) >= 2) out.push(x);
  }
  return out;
}

export function rectsFor(n: number, nums: readonly number[], target: number): Rect[] {
  return allRects(n).filter((x) => sumOf(n, nums, x) === target);
}

export interface Puzzle { n: number; nums: number[]; target: number }

interface Spec { n: number; min: number; max: number; count: [number, number]; target: [number, number] }
export const SPEC: Record<Roast, Spec> = {
  light: { n: 4, min: 1, max: 9, count: [2, 3], target: [8, 30] },
  medium: { n: 5, min: 1, max: 9, count: [3, 4], target: [12, 45] },
  dark: { n: 6, min: -4, max: 9, count: [4, 5], target: [10, 40] },
};

export function generate(roast: Roast, seed: number): Puzzle {
  const spec = SPEC[roast];
  const rng = mulberry32((seed ^ 0x72656374) >>> 0);
  const rects = allRects(spec.n);
  for (;;) {
    const nums = Array.from({ length: spec.n * spec.n }, () => {
      let v = 0;
      // 0 は使わない（0 を足しても同じ合計の長方形が増えるだけ）
      while (v === 0) v = spec.min + Math.floor(rng() * (spec.max - spec.min + 1));
      return v;
    });
    if (roast === 'dark') {
      const neg = nums.filter((v) => v < 0).length;
      if (neg < 6 || neg > 10) continue;
    }
    const counts = new Map<number, number>();
    for (const x of rects) {
      const s = sumOf(spec.n, nums, x);
      counts.set(s, (counts.get(s) ?? 0) + 1);
    }
    const pool = [...counts]
      .filter(([s, k]) => s >= spec.target[0] && s <= spec.target[1] && k >= spec.count[0] && k <= spec.count[1])
      .map(([s]) => s).sort((a, b) => a - b);
    if (!pool.length) continue;
    return { n: spec.n, nums, target: pool[Math.floor(rng() * pool.length)] };
  }
}
