// スライド（すべり駒）のエンジン。
// 盤は 4 列 × 5 行。駒は 1×1（kind 's'）、横長 2×1（'h'）、縦長 1×2（'v'）、大きな 2×2（'m'）。空きは 2 マス。
// 1 手 = 駒を 1 つ、同じ向きに何マスでも（空いている限り）すべらせること。
// 目標：大きな駒を下 2 行・中央 2 列（左上が 3 行目・1 列目）へ運ぶ。出口は下辺中央の切れ目。
//
// 盤面の符号（グリッド 20 マス）：0 空き、1 小駒、2/3 横長の左/右、4/5 縦長の上/下、6/7/8/9 大駒の左上/右上/左下/右下。
// 同じ形の駒は区別しない（符号だけで状態を表す）ので、状態数が減り、BFS が速い。
import { mulberry32 } from '../../lib/random';
import type { Roast } from '../types';

export const ROWS = 5;
export const COLS = 4;
export const CELLS = ROWS * COLS;
export const GOAL_R = 3;
export const GOAL_C = 1;

export type Kind = 's' | 'h' | 'v' | 'm';
export const DIMS: Record<Kind, [number, number]> = { s: [1, 1], h: [2, 1], v: [1, 2], m: [2, 2] }; // [幅, 高さ]

export interface Piece {
  id: number;
  kind: Kind;
  r: number;
  c: number;
}
/** 駒の動き：駒 id と、動いた行・列の差（どちらか一方だけが 0 以外） */
export type Move = [id: number, dr: number, dc: number];

export const DIRS: [number, number][] = [[-1, 0], [1, 0], [0, -1], [0, 1]];
export const DIR_NAME = ['上', '下', '左', '右'];

// ---------- 盤面 ⇄ 駒 ----------
const CODE_KIND: Record<number, Kind> = { 1: 's', 2: 'h', 4: 'v', 6: 'm' };

function place(g: Uint8Array, kind: Kind, r: number, c: number) {
  const i = r * COLS + c;
  switch (kind) {
    case 's': g[i] = 1; break;
    case 'h': g[i] = 2; g[i + 1] = 3; break;
    case 'v': g[i] = 4; g[i + COLS] = 5; break;
    case 'm': g[i] = 6; g[i + 1] = 7; g[i + COLS] = 8; g[i + COLS + 1] = 9; break;
  }
}

export function toGrid(pieces: Piece[]): Uint8Array {
  const g = new Uint8Array(CELLS);
  for (const p of pieces) place(g, p.kind, p.r, p.c);
  return g;
}

/** 盤面から駒の並びを作る（左上から順に番号を振る）。駒の番号は問題ごとに固定 */
export function piecesOf(g: Uint8Array): Piece[] {
  const out: Piece[] = [];
  for (let i = 0; i < CELLS; i++) {
    const k = CODE_KIND[g[i]];
    if (k) out.push({ id: out.length, kind: k, r: Math.floor(i / COLS), c: i % COLS });
  }
  return out;
}

export const isGoalPieces = (ps: Piece[]) => ps.some((p) => p.kind === 'm' && p.r === GOAL_R && p.c === GOAL_C);
const isGoalGrid = (g: Uint8Array) => g[GOAL_R * COLS + GOAL_C] === 6;

/** 1 つの駒の動かせる手（向きごとに、すべらせられる最大マス数） */
function slideRoom(g: Uint8Array, kind: Kind, r: number, c: number, d: number): number {
  const [w, h] = DIMS[kind];
  const [dr, dc] = DIRS[d];
  let k = 0;
  for (;;) {
    const step = k + 1;
    let ok = true;
    if (dr !== 0) {
      const rr = dr > 0 ? r + h - 1 + step : r - step;
      if (rr < 0 || rr >= ROWS) ok = false;
      else for (let x = 0; x < w && ok; x++) if (g[rr * COLS + c + x] !== 0) ok = false;
    } else {
      const cc = dc > 0 ? c + w - 1 + step : c - step;
      if (cc < 0 || cc >= COLS) ok = false;
      else for (let y = 0; y < h && ok; y++) if (g[(r + y) * COLS + cc] !== 0) ok = false;
    }
    if (!ok) return k;
    k = step;
  }
}

/** 駒 p を（dr, dc）動かせるか。動かせるなら動かした後の駒の並びを返す */
export function applyMove(pieces: Piece[], mv: Move): Piece[] | null {
  const [id, dr, dc] = mv;
  const p = pieces[id];
  if (!p || (dr !== 0) === (dc !== 0)) return null;
  const g = toGrid(pieces);
  const d = dr < 0 ? 0 : dr > 0 ? 1 : dc < 0 ? 2 : 3;
  const dist = Math.abs(dr || dc);
  if (slideRoom(g, p.kind, p.r, p.c, d) < dist) return null;
  return pieces.map((q) => (q.id === id ? { ...q, r: q.r + dr, c: q.c + dc } : q));
}

/** 駒ごとの、4 方向へ動かせるマス数 [上, 下, 左, 右] */
export function rooms(pieces: Piece[]): number[][] {
  const g = toGrid(pieces);
  return pieces.map((p) => [0, 1, 2, 3].map((d) => slideRoom(g, p.kind, p.r, p.c, d)));
}

// ---------- 状態の番号づけ（5 進数。2 段目以降のマスは符号 0 にして 1 つの数に収める） ----------
const P5 = new Float64Array(CELLS);
{
  let x = 1;
  for (let i = 0; i < CELLS; i++) { P5[i] = x; x *= 5; }
}
const KEYCODE = [0, 1, 2, 0, 3, 0, 4, 0, 0, 0];
export function keyOf(g: Uint8Array): number {
  let k = 0;
  for (let i = 0; i < CELLS; i++) k += KEYCODE[g[i]] * P5[i];
  return k;
}

interface Graph {
  states: Uint8Array[];
  adj: number[][];
  goals: number[];
  index: Map<number, number>;
}

/** g0 から行ける全状態を集める。cap を超えたら null */
function enumerate(g0: Uint8Array, cap: number): Graph | null {
  const states: Uint8Array[] = [g0];
  const keys: number[] = [keyOf(g0)];
  const adj: number[][] = [[]];
  const index = new Map<number, number>([[keys[0], 0]]);
  const goals: number[] = [];
  for (let s = 0; s < states.length; s++) {
    const g = states[s];
    const key0 = keys[s];
    if (isGoalGrid(g)) goals.push(s);
    for (let i = 0; i < CELLS; i++) {
      const code = g[i];
      const kind = CODE_KIND[code];
      if (!kind) continue;
      const r = (i / COLS) | 0, c = i % COLS;
      const kc = KEYCODE[code];
      const [w, h] = DIMS[kind];
      for (let d = 0; d < 4; d++) {
        const room = slideRoom(g, kind, r, c, d);
        for (let k = 1; k <= room; k++) {
          const ni = i + (DIRS[d][0] * COLS + DIRS[d][1]) * k;
          // 鍵は、動いた駒の左上のマスの分だけが変わる
          const key = key0 + kc * (P5[ni] - P5[i]);
          let t = index.get(key);
          if (t === undefined) {
            if (states.length >= cap) return null;
            t = states.length;
            index.set(key, t);
            keys.push(key);
            const n = g.slice();
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) n[i + y * COLS + x] = 0;
            place(n, kind, r + DIRS[d][0] * k, c + DIRS[d][1] * k);
            states.push(n);
            adj.push([]);
          }
          adj[s].push(t);
        }
      }
    }
  }
  return { states, adj, goals, index };
}

function distances(gr: Graph): Int16Array {
  const dist = new Int16Array(gr.states.length).fill(-1);
  const queue: number[] = [];
  for (const g of gr.goals) { dist[g] = 0; queue.push(g); }
  for (let q = 0; q < queue.length; q++) {
    const s = queue[q];
    for (const t of gr.adj[s]) if (dist[t] < 0) { dist[t] = dist[s] + 1; queue.push(t); }
  }
  return dist;
}

/** 状態（駒の並び）ごとの「ゴールまでの最短手数」の表。解けない問題なら null */
export interface Analysis {
  dist: Map<number, number>;
  size: number;
}
export function analyze(pieces: Piece[], cap = 60000): Analysis | null {
  const gr = enumerate(toGrid(pieces), cap);
  if (!gr || !gr.goals.length) return null;
  const d = distances(gr);
  const dist = new Map<number, number>();
  gr.index.forEach((id, key) => dist.set(key, d[id]));
  return { dist, size: gr.states.length };
}

export const distOf = (a: Analysis, pieces: Piece[]) => a.dist.get(keyOf(toGrid(pieces)));

/** 最短で進む次の一手（そのとき動かす駒と動き）。ゴール済みなら null */
export function bestMove(a: Analysis, pieces: Piece[]): Move | null {
  const here = distOf(a, pieces);
  if (here === undefined || here === 0) return null;
  const rm = rooms(pieces);
  let best: Move | null = null;
  for (const p of pieces) {
    for (let d = 0; d < 4; d++) {
      for (let k = 1; k <= rm[p.id][d]; k++) {
        const mv: Move = [p.id, DIRS[d][0] * k, DIRS[d][1] * k];
        const next = applyMove(pieces, mv)!;
        if (distOf(a, next) === here - 1) {
          // 大駒の動きを優先し、同じなら短い動きを選ぶ
          if (!best || (p.kind === 'm' && pieces[best[0]].kind !== 'm')) best = mv;
        }
      }
    }
  }
  return best;
}

// ---------- 生成 ----------
export interface Slide {
  roast: Roast;
  seed: number;
  pieces: Piece[];
  /** 最短手数 */
  optimal: number;
  /** 到達できる状態の数 */
  states: number;
}

export const RANGE: Record<Roast, [number, number]> = { light: [10, 20], medium: [25, 45], dark: [60, 999] };

/** 駒の組み合わせ（小駒・横長・縦長の数）。小駒 + 2 × (横長 + 縦長) = 14 マス。重みは、実際に解ける盤が多く作れるものほど大きい */
const MIXES: { s: number; h: number; v: number; w: number }[] = [
  { s: 4, h: 1, v: 4, w: 6 },
  { s: 4, h: 0, v: 5, w: 2 },
  { s: 4, h: 4, v: 1, w: 2 },
  { s: 4, h: 5, v: 0, w: 1 },
  { s: 2, h: 2, v: 4, w: 2 },
  { s: 2, h: 1, v: 5, w: 1 },
  { s: 2, h: 3, v: 3, w: 2 },
  { s: 2, h: 4, v: 2, w: 2 },
  { s: 6, h: 4, v: 0, w: 1 },
];

/** 大駒を置き、空き 2 マスを決め、残りを（指定の組み合わせになるまで）ランダムな駒で敷き詰める */
function randomLayout(rng: () => number, mix: { s: number; h: number; v: number }): Uint8Array {
  const g = new Uint8Array(CELLS);
  const taken = new Uint8Array(CELLS);
  const singleW = mix.s / (mix.s + mix.h + mix.v);
  for (;;) {
    taken.fill(0);
    const mr = Math.floor(rng() * (ROWS - 1)), mc = Math.floor(rng() * (COLS - 1));
    if (mr === GOAL_R && mc === GOAL_C) continue;
    for (const [y, x] of [[0, 0], [0, 1], [1, 0], [1, 1]]) taken[(mr + y) * COLS + mc + x] = 1;
    let holes = 0;
    while (holes < 2) {
      const i = Math.floor(rng() * CELLS);
      if (!taken[i]) { taken[i] = 2; holes++; }
    }
    g.fill(0);
    place(g, 'm', mr, mc);
    const n = { s: 0, h: 0, v: 0 };
    for (let i = 0; i < CELLS; i++) {
      if (taken[i]) continue;
      const r = Math.floor(i / COLS), c = i % COLS;
      const canH = c < COLS - 1 && !taken[i + 1];
      const canV = r < ROWS - 1 && !taken[i + COLS];
      let kind: Kind = 's';
      if (rng() >= singleW) {
        if (canH && canV) kind = rng() * (mix.h + mix.v) < mix.h ? 'h' : 'v';
        else if (canH) kind = 'h';
        else if (canV) kind = 'v';
      }
      n[kind as 's' | 'h' | 'v']++;
      place(g, kind, r, c);
      taken[i] = 1;
      if (kind === 'h') taken[i + 1] = 1;
      if (kind === 'v') taken[i + COLS] = 1;
    }
    if (n.s === mix.s && n.h === mix.h && n.v === mix.v) return g;
  }
}

/** よく知られた配置（ここでは使わない）：大駒が上中央、縦長が両脇、横長が真ん中、小駒が 4 つ */
const FAMOUS = new Set<number>();
{
  const f = piecesOf(Uint8Array.from([4, 6, 7, 4, 5, 8, 9, 5, 4, 2, 3, 4, 5, 1, 1, 5, 1, 0, 0, 1]));
  const g = toGrid(f);
  FAMOUS.add(keyOf(g));
  const m = new Uint8Array(CELLS); // 左右反転
  for (const p of f) place(m, p.kind, p.r, COLS - p.c - DIMS[p.kind][0]);
  FAMOUS.add(keyOf(m));
}

const CAP = 30000;
const TRIES = 400;

/** 問題を作る（同じ roast と seed なら同じ問題）。範囲に入る最短手数の開始位置を、到達できる状態から選ぶ */
export function generate(roast: Roast, seed: number): Slide {
  const rng = mulberry32((seed * 2654435761 + (roast === 'light' ? 11 : roast === 'medium' ? 22 : 33)) >>> 0);
  const [lo, hi] = RANGE[roast];
  let fallback: Slide | null = null;
  for (let t = 0; t < TRIES; t++) {
    let x = rng() * MIXES.reduce((a, m) => a + m.w, 0);
    const mix = MIXES.find((m) => (x -= m.w) < 0) ?? MIXES[0];
    const g0 = randomLayout(rng, mix);
    const gr = enumerate(g0, CAP);
    if (!gr || !gr.goals.length) continue;
    const d = distances(gr);
    let maxd = 0;
    for (let i = 0; i < d.length; i++) if (d[i] > maxd) maxd = d[i];
    // 範囲に入る状態から選ぶ。むずかしいは、その盤でいちばん遠い付近から
    const floor = roast === 'dark' ? Math.max(lo, maxd - 4) : lo;
    const pool: number[] = [];
    for (let i = 0; i < d.length; i++) if (d[i] >= floor && d[i] <= hi && !FAMOUS.has(keyOf(gr.states[i]))) pool.push(i);
    if (pool.length) {
      const pick = pool[Math.floor(rng() * pool.length)];
      return { roast, seed, pieces: piecesOf(gr.states[pick]), optimal: d[pick], states: gr.states.length };
    }
    // 範囲に届かなかったとき用に、いちばん近いものを覚えておく
    const gap = Math.abs(maxd - lo);
    if (!fallback || gap < Math.abs(fallback.optimal - lo)) {
      let pick = 0;
      for (let i = 0; i < d.length; i++) if (d[i] === maxd) { pick = i; break; }
      fallback = { roast, seed, pieces: piecesOf(gr.states[pick]), optimal: maxd, states: gr.states.length };
    }
  }
  return fallback!;
}

