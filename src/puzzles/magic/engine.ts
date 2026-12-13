// 魔方陣エンジン。盤面は n*n の flat 配列（行優先）、0 = 空、値は 1..n²。
// どの行・列・2 本の対角線も合計が n(n²+1)/2。
import { mulberry32, shuffle } from '../../lib/random';
import type { Roast } from '../types';

export interface Magic {
  n: number;
  total: number;
  givens: number[];
  solution: number[];
}

export const SIZE: Record<Roast, number> = { light: 4, medium: 5, dark: 5 };
export const magicTotal = (n: number) => (n * (n * n + 1)) / 2;

// ---------- 線（行・列・対角線） ----------
export type LineKind = 'row' | 'col' | 'diag' | 'anti';
export interface Line {
  kind: LineKind;
  index: number;
  cells: number[];
}
interface Layout {
  n: number;
  lines: Line[];
  cellLines: number[][]; // マスごとの線の番号
}
const layouts = new Map<number, Layout>();

export function layout(n: number): Layout {
  const hit = layouts.get(n);
  if (hit) return hit;
  const lines: Line[] = [];
  for (let r = 0; r < n; r++) lines.push({ kind: 'row', index: r, cells: Array.from({ length: n }, (_, c) => r * n + c) });
  for (let c = 0; c < n; c++) lines.push({ kind: 'col', index: c, cells: Array.from({ length: n }, (_, r) => r * n + c) });
  lines.push({ kind: 'diag', index: 0, cells: Array.from({ length: n }, (_, i) => i * n + i) });
  lines.push({ kind: 'anti', index: 0, cells: Array.from({ length: n }, (_, i) => i * n + (n - 1 - i)) });
  const cellLines: number[][] = Array.from({ length: n * n }, () => []);
  lines.forEach((l, li) => l.cells.forEach((c) => cellLines[c].push(li)));
  const out = { n, lines, cellLines };
  layouts.set(n, out);
  return out;
}

export function lineName(l: Line): string {
  switch (l.kind) {
    case 'row': return `${l.index + 1} 行目`;
    case 'col': return `${l.index + 1} 列目`;
    case 'diag': return '左上から右下への斜め';
    case 'anti': return '右上から左下への斜め';
  }
}

export function isMagic(n: number, g: number[]): boolean {
  const T = magicTotal(n);
  const seen = new Set(g);
  if (seen.size !== n * n || g.some((v) => v < 1 || v > n * n)) return false;
  return layout(n).lines.every((l) => l.cells.reduce((s, c) => s + g[c], 0) === T);
}

// ---------- 伝播 ----------
/** 線上の空きマスに入りうる数のマスク（bit v = 数 v）。使用済みの数と合計から絞る */
function lineMask(n: number, g: ArrayLike<number>, l: Line, avail: number, T: number): number {
  let k = 0;
  let s = 0;
  for (const c of l.cells) {
    if (g[c]) s += g[c];
    else k++;
  }
  if (k === 0) return 0;
  const S = T - s;
  if (S <= 0) return 0;
  if (k === 1) return S <= n * n && avail & (1 << S) ? 1 << S : 0;
  const vals: number[] = [];
  for (let v = 1; v <= n * n; v++) if (avail & (1 << v)) vals.push(v);
  let m = 0;
  if (k === 2) {
    for (const v of vals) {
      const w = S - v;
      if (w !== v && w >= 1 && w <= n * n && avail & (1 << w)) m |= 1 << v;
    }
    return m;
  }
  // k >= 3: 残りの k-1 個を最小・最大で見積もる
  for (const v of vals) {
    let lo = 0;
    let cnt = 0;
    for (let i = 0; i < vals.length && cnt < k - 1; i++) if (vals[i] !== v) { lo += vals[i]; cnt++; }
    let hi = 0;
    cnt = 0;
    for (let i = vals.length - 1; i >= 0 && cnt < k - 1; i--) if (vals[i] !== v) { hi += vals[i]; cnt++; }
    if (cnt === k - 1 && S - v >= lo && S - v <= hi) m |= 1 << v;
  }
  return m;
}

export function availMask(n: number, g: ArrayLike<number>): number {
  let a = 0;
  for (let v = 1; v <= n * n; v++) a |= 1 << v;
  for (let i = 0; i < n * n; i++) if (g[i]) a &= ~(1 << g[i]);
  return a;
}

/** 空きマスごとの候補マスク。矛盾（候補なし・合計超過・入れ場所のない数）があれば null */
export function domains(n: number, g: ArrayLike<number>): number[] | null {
  const { lines, cellLines } = layout(n);
  const T = magicTotal(n);
  const avail = availMask(n, g);
  const lm = lines.map((l) => lineMask(n, g, l, avail, T));
  // 埋まり切った線の合計チェック
  for (let li = 0; li < lines.length; li++) {
    const cells = lines[li].cells;
    let s = 0;
    let k = 0;
    for (const c of cells) { if (g[c]) s += g[c]; else k++; }
    if (k === 0 ? s !== T : s >= T) return null;
  }
  const dom: number[] = new Array(n * n).fill(0);
  let union = 0;
  for (let i = 0; i < n * n; i++) {
    if (g[i]) continue;
    let d = avail;
    for (const li of cellLines[i]) d &= lm[li];
    if (!d) return null;
    dom[i] = d;
    union |= d;
  }
  if ((avail & ~union) !== 0) return null; // 入れ場所のない数がある
  return dom;
}

const popcount = (x: number) => { let c = 0; while (x) { x &= x - 1; c++; } return c; };
const lowBit = (x: number) => 31 - Math.clz32(x & -x);

export type Reason = 'line' | 'cand' | 'hidden' | 'trial';
export interface Step {
  cell: number;
  value: number;
  reason: Reason;
  /** 'line' のときの線の番号（layout.lines の添字） */
  line?: number;
}

/** 線に空きが 1 つだけのマスを探す */
function lineStep(n: number, g: ArrayLike<number>): Step | null {
  const { lines } = layout(n);
  const T = magicTotal(n);
  for (let li = 0; li < lines.length; li++) {
    let k = 0, s = 0, cell = -1;
    for (const c of lines[li].cells) { if (g[c]) s += g[c]; else { k++; cell = c; } }
    if (k === 1) {
      const v = T - s;
      return { cell, value: v, reason: 'line', line: li };
    }
  }
  return null;
}

/** 候補が 1 つのマス／入れ場所が 1 か所の数を探す。矛盾なら 'contra' */
function candStep(n: number, g: ArrayLike<number>): Step | 'contra' | null {
  const dom = domains(n, g);
  if (!dom) return 'contra';
  let best: Step | null = null;
  for (let i = 0; i < n * n; i++) {
    if (!g[i] && popcount(dom[i]) === 1) { best = { cell: i, value: lowBit(dom[i]), reason: 'cand' }; break; }
  }
  if (best) return best;
  for (let v = 1; v <= n * n; v++) {
    let at = -1, cnt = 0;
    for (let i = 0; i < n * n; i++) if (!g[i] && dom[i] & (1 << v)) { cnt++; at = i; }
    if (cnt === 1) return { cell: at, value: v, reason: 'hidden' };
  }
  return null;
}

/** 仮に置いて伝播だけで矛盾するか */
function contradicts(n: number, g: number[], cell: number, v: number): boolean {
  const h = g.slice();
  h[cell] = v;
  return propagate(n, h, 2) === 'contra';
}

/** level 1: 線に空きが 1 つだけのマスを埋める／ level 2: 候補の絞り込みも使う。埋めたマスの数を返す前に盤面を直接更新 */
export function propagate(n: number, g: number[], level: 1 | 2): 'ok' | 'contra' {
  for (;;) {
    const ls = lineStep(n, g);
    if (ls) {
      if (level === 1) {
        if (ls.value < 1 || ls.value > n * n || g.includes(ls.value)) return 'contra';
        g[ls.cell] = ls.value;
        continue;
      }
    }
    if (level === 1) return 'ok';
    const cs = candStep(n, g);
    if (cs === 'contra') return 'contra';
    if (!cs) return 'ok';
    g[cs.cell] = cs.value;
  }
}

/** 試し置き（候補の少ないマスで、片方が矛盾なら残りが決まる）つきで次の一手を探す */
function trialStep(n: number, g: number[]): Step | null {
  const dom = domains(n, g);
  if (!dom) return null;
  const order: number[] = [];
  for (let i = 0; i < n * n; i++) if (!g[i]) order.push(i);
  order.sort((a, b) => popcount(dom[a]) - popcount(dom[b]));
  for (const i of order) {
    const sz = popcount(dom[i]);
    if (sz > 3) break;
    const alive: number[] = [];
    for (let v = 1; v <= n * n; v++) if (dom[i] & (1 << v) && !contradicts(n, g, i, v)) alive.push(v);
    if (alive.length === 1) return { cell: i, value: alive[0], reason: 'trial' };
  }
  return null;
}

/** 次の一手（ヒント用）。解けない／矛盾していれば null */
export function nextStep(n: number, g: number[]): Step | null {
  const ls = lineStep(n, g);
  if (ls && ls.value >= 1 && ls.value <= n * n && !g.includes(ls.value)) return ls;
  const cs = candStep(n, g);
  if (cs && cs !== 'contra') return cs;
  return trialStep(n, g);
}

export type Power = 'line' | 'cand' | 'trial';
/** その技だけでどこまで解けるか */
export function solveWith(n: number, givens: number[], power: Power): { solved: boolean; grid: number[] } {
  const g = givens.slice();
  if (power === 'line') {
    const r = propagate(n, g, 1);
    return { solved: r === 'ok' && !g.includes(0), grid: g };
  }
  for (;;) {
    if (propagate(n, g, 2) === 'contra') return { solved: false, grid: g };
    if (!g.includes(0)) return { solved: true, grid: g };
    if (power === 'cand') return { solved: false, grid: g };
    const t = trialStep(n, g);
    if (!t) return { solved: false, grid: g };
    g[t.cell] = t.value;
  }
}

// ---------- 全探索（解の数を 2 まで数える） ----------
export function countSolutions(n: number, givens: number[], limit = 2, rng?: () => number): { count: number; first: number[] | null } {
  let count = 0;
  let first: number[] | null = null;
  const rec = (g0: number[]) => {
    if (count >= limit) return;
    const g = g0.slice();
    if (propagate(n, g, 2) === 'contra') return;
    if (!g.includes(0)) {
      if (!isMagic(n, g)) return;
      count++;
      if (!first) first = g;
      return;
    }
    const dom = domains(n, g);
    if (!dom) return;
    let bi = -1, bs = 99;
    for (let i = 0; i < n * n; i++) if (!g[i]) { const s = popcount(dom[i]); if (s < bs) { bs = s; bi = i; } }
    let vals: number[] = [];
    for (let v = 1; v <= n * n; v++) if (dom[bi] & (1 << v)) vals.push(v);
    if (rng) vals = shuffle(vals, rng);
    for (const v of vals) {
      g[bi] = v;
      rec(g);
      if (count >= limit) return;
    }
  };
  rec(givens);
  return { count, first };
}

export function solve(n: number, givens: number[]): number[] | null {
  const r = countSolutions(n, givens, 1);
  return r.first;
}

// ---------- 生成 ----------
/** ランダムな魔方陣（探索の候補順を乱数で入れ替える） */
function randomSquare(n: number, rng: () => number): number[] {
  for (;;) {
    const r = countSolutions(n, new Array(n * n).fill(0), 1, rng);
    if (r.first) return r.first;
  }
}

function transform(n: number, g: number[], rng: () => number): number[] {
  // 回転・反転・補数（v -> n²+1-v）は魔方陣を保つ
  let h = g.slice();
  const rot = Math.floor(rng() * 4);
  for (let k = 0; k < rot; k++) {
    const t = new Array(n * n);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) t[c * n + (n - 1 - r)] = h[r * n + c];
    h = t;
  }
  if (rng() < 0.5) {
    const t = new Array(n * n);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) t[r * n + (n - 1 - c)] = h[r * n + c];
    h = t;
  }
  if (rng() < 0.5) h = h.map((v) => n * n + 1 - v);
  return h;
}

/** これ以下までは減らさない（むずかしさの下限） */
const MIN_GIVENS: Record<Roast, number> = { light: 10, medium: 12, dark: 0 };

function acceptable(roast: Roast, n: number, g: number[]): boolean {
  if (roast === 'light') return solveWith(n, g, 'line').solved;
  if (roast === 'medium') return solveWith(n, g, 'cand').solved;
  return solveWith(n, g, 'trial').solved;
}

function reduce(roast: Roast, n: number, solution: number[], rng: () => number): number[] {
  const g = solution.slice();
  let left = n * n;
  for (const i of shuffle(Array.from({ length: n * n }, (_, k) => k), rng)) {
    if (left <= MIN_GIVENS[roast]) break;
    const keep = g[i];
    g[i] = 0;
    if (!acceptable(roast, n, g)) g[i] = keep;
    else left--;
  }
  return g;
}

export function generate(roast: Roast, seed: number): Magic {
  const n = SIZE[roast];
  const rng = mulberry32(seed * 104729 + (roast === 'light' ? 3 : roast === 'medium' ? 5 : 7));
  let best: Magic | null = null;
  for (let attempt = 0; attempt < 6; attempt++) {
    const solution = transform(n, randomSquare(n, rng), rng);
    const givens = reduce(roast, n, solution, rng);
    const cand: Magic = { n, total: magicTotal(n), givens, solution };
    const needs = roast === 'light' ? true
      : roast === 'medium' ? !solveWith(n, givens, 'line').solved
      : !solveWith(n, givens, 'cand').solved;
    if (needs) return cand;
    best = cand;
  }
  return best!;
}

export function grade(p: Magic): Power {
  if (solveWith(p.n, p.givens, 'line').solved) return 'line';
  if (solveWith(p.n, p.givens, 'cand').solved) return 'cand';
  return 'trial';
}
