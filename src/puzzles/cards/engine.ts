/**
 * カードの式：数のカードと記号のカードをすべて 1 回ずつ使って、数・記号・数・記号…と並べ、目標の数にする。
 * かけ算・わり算を先に計算する。かっこは使わない。
 */
import { mulberry32 } from '../../lib/random';
import { evaluate, exprText, type Op } from '../expr';
import type { Roast } from '../types';

export interface Puzzle {
  nums: number[];
  ops: Op[];
  target: number;
  /** 目標になる並べ方（カードの番号）。表示が同じものは 1 つにまとめる */
  solutions: Arrangement[];
}

/** 数の並び（nums の番号）と記号の並び（ops の番号） */
export interface Arrangement { nums: number[]; ops: number[] }

export function permutations(n: number): number[][] {
  if (n === 0) return [[]];
  const out: number[][] = [];
  for (const p of permutations(n - 1)) for (let i = 0; i <= p.length; i++) out.push([...p.slice(0, i), n - 1, ...p.slice(i)]);
  return out;
}

export function textOf(p: Pick<Puzzle, 'nums' | 'ops'>, a: Arrangement): string {
  return exprText(a.nums.map((i) => p.nums[i]), a.ops.map((i) => p.ops[i]));
}

/** 値ごとに、そうなる並べ方を集める（表示が同じものは 1 つ。整数になる値だけ） */
export function arrangementsByValue(nums: readonly number[], ops: readonly Op[]): Map<number, Arrangement[]> {
  const map = new Map<number, Arrangement[]>();
  const seen = new Set<string>();
  const np = permutations(nums.length), op = permutations(ops.length);
  for (const a of np) for (const b of op) {
    const ns = a.map((i) => nums[i]), os = b.map((i) => ops[i]);
    const key = exprText(ns, os);
    if (seen.has(key)) continue;
    seen.add(key);
    const v = evaluate(ns, os);
    if (!v || v.d !== 1) continue;
    const list = map.get(v.n) ?? [];
    list.push({ nums: a, ops: b });
    map.set(v.n, list);
  }
  return map;
}

interface Spec { size: number; ops: Op[]; must: Op[]; max: number; target: [number, number] }
export const SPEC: Record<Roast, Spec> = {
  light: { size: 3, ops: ['+', '-', '×'], must: [], max: 4, target: [5, 40] },
  medium: { size: 4, ops: ['+', '-', '×', '÷'], must: ['÷'], max: 4, target: [5, 60] },
  dark: { size: 5, ops: ['+', '-', '×', '÷'], must: ['×', '÷'], max: 2, target: [5, 99] },
};

export function generate(roast: Roast, seed: number): Puzzle {
  const spec = SPEC[roast];
  const rng = mulberry32((seed ^ 0x63617264) >>> 0);
  for (;;) {
    const nums = Array.from({ length: spec.size }, () => 1 + Math.floor(rng() * 9)).sort((a, b) => a - b);
    const ops = Array.from({ length: spec.size - 1 }, () => spec.ops[Math.floor(rng() * spec.ops.length)]);
    if (spec.must.some((m) => !ops.includes(m))) continue;
    // 同じ記号ばかりにはしない
    if (new Set(ops).size < Math.min(2, ops.length)) continue;
    ops.sort((a, b) => '+-×÷'.indexOf(a) - '+-×÷'.indexOf(b));
    const pool: number[] = [];
    const byValue = arrangementsByValue(nums, ops);
    for (const [v, list] of byValue) {
      if (v >= spec.target[0] && v <= spec.target[1] && list.length <= spec.max) pool.push(v);
    }
    if (!pool.length) continue;
    pool.sort((a, b) => a - b);
    const target = pool[Math.floor(rng() * pool.length)];
    return { nums, ops, target, solutions: byValue.get(target)! };
  }
}

/**
 * ヒントに使う答え：いま置いてあるカードと、左から一番長く合う答え。
 * placedNums・placedOps は、各場所に置いたカードの番号（空きは -1）
 */
export function closestSolution(p: Puzzle, placedNums: readonly number[], placedOps: readonly number[]): Arrangement {
  const score = (a: Arrangement) => {
    let k = 0;
    for (let i = 0; i < a.nums.length; i++) {
      if (placedNums[i] < 0 || p.nums[placedNums[i]] !== p.nums[a.nums[i]]) break;
      k++;
      if (i < a.ops.length) {
        if (placedOps[i] < 0 || p.ops[placedOps[i]] !== p.ops[a.ops[i]]) break;
        k++;
      }
    }
    return k;
  };
  return p.solutions.reduce((best, a) => (score(a) > score(best) ? a : best), p.solutions[0]);
}
