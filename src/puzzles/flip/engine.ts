/**
 * 裏返し：マスを押すと、そのマスと上下左右が裏返る。全部を表（0）にする。
 * 盤面は 0 = 明るい面、1 = 暗い面。押し方は GF(2) の連立方程式として解く。
 */
import { mulberry32, shuffle } from '../../lib/random';
import type { Roast } from '../types';

export const SIZE: Record<Roast, number> = { light: 4, medium: 5, dark: 6 };
/** 最少の押す回数の範囲 */
export const MIN_RANGE: Record<Roast, [number, number]> = { light: [4, 6], medium: [8, 12], dark: [12, 18] };

export interface FlipPuzzle {
  n: number;
  /** 最初の盤面（1 = 暗い面） */
  start: number[];
  /** 最少の押し方（マスの番号） */
  solution: number[];
  min: number;
}

/** マス p を押したときに裏返るマス */
export function affected(n: number, p: number): number[] {
  const r = Math.floor(p / n), c = p % n;
  const out = [p];
  if (r > 0) out.push(p - n);
  if (r < n - 1) out.push(p + n);
  if (c > 0) out.push(p - 1);
  if (c < n - 1) out.push(p + 1);
  return out;
}

export function press(n: number, board: number[], p: number): number[] {
  const b = board.slice();
  for (const q of affected(n, p)) b[q] ^= 1;
  return b;
}

export const isClear = (board: number[]) => board.every((x) => x === 0);

interface Elim {
  n: number;
  /** 各行を [係数のビット列 | 右辺の置き場所] として持つ（ビット列は number[]） */
  basisFor: (board: number[]) => number[] | null;
  nullBasis: number[][];
}

const cache = new Map<number, Elim>();

/** n×n の押す行列を一度だけ掃き出し、任意の盤面を解けるようにする */
function prepare(n: number): Elim {
  const hit = cache.get(n);
  if (hit) return hit;
  const N = n * n;
  // 列 j = マス j を押したときの変化。拡大行列 [A | I] を掃き出して左逆像を得る。
  // 行 i: A の i 行目（マス i が変わる押し方）、I の i 行目
  const rows: { a: bigint; t: bigint }[] = [];
  for (let i = 0; i < N; i++) {
    let a = 0n;
    for (const q of affected(n, i)) a |= 1n << BigInt(q); // 対称行列
    rows.push({ a, t: 1n << BigInt(i) });
  }
  const pivotRow: number[] = new Array(N).fill(-1);
  let used = 0;
  const work = rows.map((r) => ({ ...r }));
  const placed: boolean[] = new Array(N).fill(false);
  for (let col = 0; col < N; col++) {
    let sel = -1;
    for (let i = 0; i < N; i++) if (!placed[i] && (work[i].a >> BigInt(col)) & 1n) { sel = i; break; }
    if (sel < 0) continue;
    placed[sel] = true;
    pivotRow[col] = sel;
    used++;
    for (let i = 0; i < N; i++) {
      if (i !== sel && (work[i].a >> BigInt(col)) & 1n) {
        work[i].a ^= work[sel].a;
        work[i].t ^= work[sel].t;
      }
    }
  }
  // 掃き出しで a = 0 になった行の t は「A を掛けると 0」になる、つまり行の組み合わせ（対称なので零空間そのもの）
  const nullBasis: number[][] = [];
  for (let i = 0; i < N; i++) {
    if (!placed[i]) {
      const v = new Array<number>(N).fill(0);
      for (let k = 0; k < N; k++) v[k] = Number((work[i].t >> BigInt(k)) & 1n);
      nullBasis.push(v);
    }
  }
  const e: Elim = {
    n,
    nullBasis,
    basisFor: (board) => {
      // b と零行の t との内積がすべて 0 なら解がある
      let b = 0n;
      for (let k = 0; k < N; k++) if (board[k]) b |= 1n << BigInt(k);
      const dot = (t: bigint) => {
        let x = b & t, par = 0;
        while (x) { par ^= 1; x &= x - 1n; }
        return par;
      };
      for (let i = 0; i < N; i++) if (!placed[i] && dot(work[i].t)) return null;
      const x = new Array<number>(N).fill(0);
      for (let col = 0; col < N; col++) {
        const r = pivotRow[col];
        if (r >= 0 && dot(work[r].t)) x[col] = 1;
      }
      return x;
    },
  };
  void used;
  cache.set(n, e);
  return e;
}

/** 盤面を全部表にする、最少の押し方（解がなければ null）。零空間を全部試して最小を選ぶ */
export function minSolution(n: number, board: number[]): number[] | null {
  const e = prepare(n);
  const x0 = e.basisFor(board);
  if (!x0) return null;
  const k = e.nullBasis.length;
  let best = x0, bestW = x0.reduce((a, b) => a + b, 0);
  for (let m = 1; m < 1 << k; m++) {
    const x = x0.slice();
    for (let j = 0; j < k; j++) if (m & (1 << j)) for (let i = 0; i < x.length; i++) x[i] ^= e.nullBasis[j][i];
    const w = x.reduce((a, b) => a + b, 0);
    if (w < bestW) { best = x; bestW = w; }
  }
  const out: number[] = [];
  best.forEach((v, i) => v && out.push(i));
  return out;
}

export function generate(roast: Roast, seed: number): FlipPuzzle {
  const n = SIZE[roast];
  const N = n * n;
  const rng = mulberry32((seed ^ 0x666c6970) >>> 0);
  const [lo, hi] = MIN_RANGE[roast];
  for (let guard = 0; guard < 4000; guard++) {
    const k = lo + Math.floor(rng() * (hi - lo + 1));
    const cells = shuffle(Array.from({ length: N }, (_, i) => i), rng).slice(0, k);
    let b = new Array<number>(N).fill(0);
    for (const p of cells) b = press(n, b, p);
    const sol = minSolution(n, b);
    if (sol && sol.length >= lo && sol.length <= hi) return { n, start: b, solution: sol, min: sol.length };
  }
  // ここには来ないはずだが、念のための逃げ道
  let b = new Array<number>(N).fill(0);
  const cells = [0, 5, 10, 15].map((c) => c % N);
  for (const p of cells) b = press(n, b, p);
  const sol = minSolution(n, b)!;
  return { n, start: b, solution: sol, min: sol.length };
}
