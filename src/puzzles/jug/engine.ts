/**
 * 水差し：大きさの違う容器のあいだで水を注ぎ分け、どれかの容器にちょうど決まった量の水を入れる。
 * 注ぐときは「注ぐ側が空になる」か「受ける側がいっぱいになる」まで注ぐ（途中で止められない）。
 * 状態の数は小さい（容器 3 つ・各 15 dL 以下なら 4096 以下）ので、幅優先探索で最少手数を求める。
 */
import { mulberry32, shuffle } from '../../lib/random';
import type { Roast } from '../types';

/**
 * 1 手。[from, to] で、from = -1 は「蛇口で満たす」、to = -1 は「流しに空ける」、
 * どちらも容器の番号なら from から to へ注ぐ
 */
export type Move = [number, number];

export interface JugPuzzle {
  /** 容器の大きさ（dL）。左から並べる順 */
  caps: number[];
  /** 最初に入っている水 */
  start: number[];
  /** はかる量 */
  target: number;
  /** 蛇口と流しを使えるか（使えないときは、最初の水だけを注ぎ分ける） */
  tap: boolean;
  /** 最少の手順 */
  solution: Move[];
  min: number;
}

/** 最少の手数の範囲 */
export const MIN_RANGE: Record<Roast, [number, number]> = { light: [4, 6], medium: [6, 9], dark: [9, 13] };
/**
 * 出す最少手数。容器 2 つで蛇口と流しを使うときは、満たす・注ぐ・空けるが交互になるので、
 * 最少手数は偶数になる（5 手の問題は作れない）
 */
const WANTS: Record<Roast, number[]> = { light: [4, 6], medium: [6, 7, 8, 9], dark: [9, 10, 11, 12, 13] };
/** 容器の数 */
export const JUGS: Record<Roast, number> = { light: 2, medium: 3, dark: 3 };

export const isGoal = (amounts: number[], target: number) => amounts.includes(target);

/** 手を打った後の水の量。打てない手（何も変わらない手）なら null */
export function applyMove(caps: number[], amounts: number[], [from, to]: Move, tap: boolean): number[] | null {
  const n = caps.length;
  const ok = (i: number) => Number.isInteger(i) && i >= 0 && i < n;
  const a = amounts.slice();
  if (from === -1) {
    if (!tap || !ok(to) || a[to] === caps[to]) return null;
    a[to] = caps[to];
    return a;
  }
  if (to === -1) {
    if (!tap || !ok(from) || a[from] === 0) return null;
    a[from] = 0;
    return a;
  }
  if (!ok(from) || !ok(to) || from === to) return null;
  const w = Math.min(a[from], caps[to] - a[to]);
  if (w === 0) return null;
  a[from] -= w;
  a[to] += w;
  return a;
}

/** いまの量から打てる手（並びは決まった順：注ぐ → 満たす → 空ける） */
export function legalMoves(caps: number[], amounts: number[], tap: boolean): Move[] {
  const n = caps.length;
  const out: Move[] = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j && applyMove(caps, amounts, [i, j], tap)) out.push([i, j]);
  if (tap) {
    for (let j = 0; j < n; j++) if (applyMove(caps, amounts, [-1, j], tap)) out.push([-1, j]);
    for (let i = 0; i < n; i++) if (applyMove(caps, amounts, [i, -1], tap)) out.push([i, -1]);
  }
  return out;
}

const keyOf = (a: number[]) => a.join(',');

/** いまの量から、はかる量に届く最少の手順（届かなければ null）。すでに届いていれば [] */
export function shortest(caps: number[], amounts: number[], target: number, tap: boolean): Move[] | null {
  if (isGoal(amounts, target)) return [];
  const prev = new Map<string, { from: string; move: Move } | null>([[keyOf(amounts), null]]);
  let frontier = [amounts];
  while (frontier.length) {
    const next: number[][] = [];
    for (const s of frontier) {
      const ks = keyOf(s);
      for (const m of legalMoves(caps, s, tap)) {
        const t = applyMove(caps, s, m, tap)!;
        const kt = keyOf(t);
        if (prev.has(kt)) continue;
        prev.set(kt, { from: ks, move: m });
        if (isGoal(t, target)) {
          const path: Move[] = [];
          for (let k: string | undefined = kt; k !== undefined; ) {
            const p = prev.get(k);
            if (!p) break;
            path.push(p.move);
            k = p.from;
          }
          return path.reverse();
        }
        next.push(t);
      }
    }
    frontier = next;
  }
  return null;
}

/** 最初の量から届くすべての量の組と、そこまでの最少手数 */
function reach(caps: number[], start: number[], tap: boolean): Map<string, { amounts: number[]; d: number }> {
  const seen = new Map<string, { amounts: number[]; d: number }>([[keyOf(start), { amounts: start, d: 0 }]]);
  let frontier = [start];
  for (let d = 1; frontier.length; d++) {
    const next: number[][] = [];
    for (const s of frontier) {
      for (const m of legalMoves(caps, s, tap)) {
        const t = applyMove(caps, s, m, tap)!;
        const k = keyOf(t);
        if (seen.has(k)) continue;
        seen.set(k, { amounts: t, d });
        next.push(t);
      }
    }
    frontier = next;
  }
  return seen;
}

/** 量 x をはかる最少手数（量ごと）。最初からある量や、容器の大きさそのもの（満たすだけ）は除く */
function bestPerTarget(caps: number[], start: number[], tap: boolean): Map<number, number> {
  const best = new Map<number, number>();
  for (const { amounts, d } of reach(caps, start, tap).values()) {
    for (const x of amounts) {
      if (x <= 0) continue;
      if (!best.has(x) || d < best.get(x)!) best.set(x, d);
    }
  }
  for (const x of start) best.delete(x);
  if (tap) for (const c of caps) best.delete(c);
  return best;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

function candidate(roast: Roast, rng: () => number): { caps: number[]; start: number[]; tap: boolean } {
  const pick = (lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
  if (roast === 'light') {
    const caps = shuffle(Array.from({ length: 11 }, (_, i) => i + 3), rng).slice(0, 2).sort((a, b) => b - a);
    return { caps, start: [0, 0], tap: true };
  }
  if (roast === 'medium') {
    const caps = shuffle(Array.from({ length: 10 }, (_, i) => i + 3), rng).slice(0, 3).sort((a, b) => b - a);
    return { caps, start: [0, 0, 0], tap: true };
  }
  // むずかしい：蛇口も流しもなし。いちばん大きな容器だけが満杯で、その水を注ぎ分ける
  const big = pick(8, 15);
  const rest = shuffle(Array.from({ length: big - 3 }, (_, i) => i + 2), rng).slice(0, 2).sort((a, b) => b - a);
  return { caps: [big, ...rest], start: [big, 0, 0], tap: false };
}

export function generate(roast: Roast, seed: number): JugPuzzle {
  const rng = mulberry32((seed ^ 0x6a756721) >>> 0);
  const [lo, hi] = MIN_RANGE[roast];
  // 手数の短いものに偏らないよう、先に最少手数を決めてから、その手数の問題を探す
  const want = WANTS[roast][Math.floor(rng() * WANTS[roast].length)];
  for (let guard = 0; guard < 3000; guard++) {
    const { caps, start, tap } = candidate(roast, rng);
    // 大きさがすべて同じ数の倍数だと、はかれる量が少なくて単調になるので避ける
    if (caps.reduce(gcd) !== 1) continue;
    const best = bestPerTarget(caps, start, tap);
    // 探しても見つからないときは、範囲の中の手数なら何でもよいことにする
    const fits = (d: number) => (guard < 1500 ? d === want : d >= lo && d <= hi);
    const ok = [...best].filter(([, d]) => fits(d)).map(([x]) => x).sort((a, b) => a - b);
    if (!ok.length) continue;
    const target = ok[Math.floor(rng() * ok.length)];
    const solution = shortest(caps, start, target, tap)!;
    return { caps, start, target, tap, solution, min: solution.length };
  }
  // ここには来ないはずだが、念のための逃げ道（5 dL と 3 dL で 4 dL をはかる）
  const caps = [5, 3], start = [0, 0];
  const solution = shortest(caps, start, 4, true)!;
  return { caps, start, target: 4, tap: true, solution, min: solution.length };
}
