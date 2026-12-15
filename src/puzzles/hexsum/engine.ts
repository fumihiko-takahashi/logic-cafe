/**
 * 六角形の和：六角形に並んだ 19 マスの数から、一直線に隣り合う 3 マスで、合計が目標の数になる並びをすべて探す。
 * 目標の数は難しさに応じて 1〜3 つ。順に出す。
 */
import { mulberry32 } from '../../lib/random';
import type { Roast } from '../types';

/** マス（六角形の座標 q・r。|q|、|r|、|q+r| がすべて 2 以下） */
export interface Cell { q: number; r: number }
export const CELLS: Cell[] = [];
for (let r = -2; r <= 2; r++) for (let q = -2; q <= 2; q++) if (Math.abs(q + r) <= 2) CELLS.push({ q, r });
export const CELL_COUNT = CELLS.length; // 19

const indexOf = (q: number, r: number) => CELLS.findIndex((c) => c.q === q && c.r === r);

/** 一直線に隣り合う 3 マス（真ん中のマスが 2 番目）。横・右下がり・右上がりの 3 方向 */
export const LINES: number[][] = [];
for (const [dq, dr] of [[1, 0], [0, 1], [1, -1]]) {
  CELLS.forEach((c, i) => {
    const b = indexOf(c.q + dq, c.r + dr), e = indexOf(c.q + 2 * dq, c.r + 2 * dr);
    if (b >= 0 && e >= 0) LINES.push([i, b, e]);
  });
}

export const lineKey = (cells: readonly number[]) => cells.slice().sort((a, b) => a - b).join(',');
const LINE_BY_KEY = new Map(LINES.map((l) => [lineKey(l), l]));

/** 選んだ 3 マスが一直線に隣り合っていれば、その並び（端・真ん中・端の順）を返す */
export function lineOf(cells: readonly number[]): number[] | null {
  return cells.length === 3 ? LINE_BY_KEY.get(lineKey(cells)) ?? null : null;
}

export const sumOf = (nums: readonly number[], line: readonly number[]) => line.reduce((s, i) => s + nums[i], 0);

export function linesFor(nums: readonly number[], target: number): number[][] {
  return LINES.filter((l) => sumOf(nums, l) === target);
}

export interface Puzzle { nums: number[]; targets: number[] }

interface Spec { min: number; max: number; rounds: number; count: [number, number] }
export const SPEC: Record<Roast, Spec> = {
  light: { min: 1, max: 9, rounds: 1, count: [2, 3] },
  medium: { min: 1, max: 15, rounds: 2, count: [2, 4] },
  dark: { min: -5, max: 15, rounds: 3, count: [3, 5] },
};

export function generate(roast: Roast, seed: number): Puzzle {
  const spec = SPEC[roast];
  const rng = mulberry32((seed ^ 0x68657873) >>> 0);
  for (;;) {
    const nums = Array.from({ length: CELL_COUNT }, () => spec.min + Math.floor(rng() * (spec.max - spec.min + 1)));
    // むずかしいでは、負の数を 3〜6 マスに
    if (roast === 'dark') {
      const neg = nums.filter((n) => n < 0).length;
      if (neg < 3 || neg > 6) continue;
    }
    const counts = new Map<number, number>();
    for (const l of LINES) {
      const s = sumOf(nums, l);
      counts.set(s, (counts.get(s) ?? 0) + 1);
    }
    const pool = [...counts].filter(([, k]) => k >= spec.count[0] && k <= spec.count[1]).map(([s]) => s).sort((a, b) => a - b);
    if (pool.length < spec.rounds) continue;
    const targets: number[] = [];
    while (targets.length < spec.rounds) {
      const t = pool.splice(Math.floor(rng() * pool.length), 1)[0];
      targets.push(t);
    }
    return { nums, targets };
  }
}
