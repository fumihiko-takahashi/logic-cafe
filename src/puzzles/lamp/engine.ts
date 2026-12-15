// 照明（ライトアップ系）のエンジン。
// 盤面は n × n。白いマスに照明を置き、すべての白いマスを照らす。黒いマス（壁）は光を通さない。
// 照明は縦横に壁まで光を届け、2 つの照明が互いを照らしてはいけない。数字つきの壁は、上下左右に接する照明の数を示す。
//
// マスの番号は行優先（r * n + c）。
// 解く途中の状態：0 = 未定、1 = 照明あり、2 = 照明なし（・）。
//
// 解き方（solve）は人が使う推論だけで進める。推論だけで最後まで解ければ、答えは 1 つに決まる。
//   基本：壁の数字（足りない分だけ残りの場所に置く／そろったら残りには置かない）、
//         すでに照らされたマスには置けない、照らされていないマスの置き場所が 1 か所ならそこに置く
//   仮置き：あるマスに照明を置く（置かない）と仮定して基本の推論を進め、矛盾が出たら逆に決まる
import { mulberry32, shuffle } from '../../lib/random';
import type { Roast } from '../types';

export interface Lamp {
  n: number;
  /** 壁のマス（行優先） */
  wall: boolean[];
  /** 壁の数字（行優先）。壁でない、または数字のない壁は null */
  clues: (number | null)[];
  /** 答え（1 = 照明あり） */
  solution: number[];
}

export type Level = 'basic' | 'trial';

export const SIZE: Record<Roast, number> = { light: 7, medium: 10, dark: 10 };

export type StepReason = 'wall-fill' | 'wall-full' | 'only' | 'trial';

export interface Step {
  cell: number;
  /** 1 = 照明を置く、2 = ・をつける */
  value: 1 | 2;
  reason: StepReason;
  /** wall-fill / wall-full のときの壁 */
  wall?: number;
  /** only のとき、照らしたいマス */
  target?: number;
}

// ---------- 盤面の形（壁の配置ごと） ----------
export interface Topo {
  n: number;
  wall: boolean[];
  whites: number[];
  walls: number[];
  /** 白いマスから見通せるマス（自分を含む、壁まで） */
  vis: number[][];
  /** 壁に接する白いマス */
  nbr: number[][];
}

export function buildTopo(n: number, wall: boolean[]): Topo {
  const whites: number[] = [];
  const walls: number[] = [];
  const vis: number[][] = new Array(n * n);
  const nbr: number[][] = new Array(n * n);
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      const i = r * n + c;
      if (wall[i]) {
        walls.push(i);
        const l: number[] = [];
        if (r > 0 && !wall[i - n]) l.push(i - n);
        if (r < n - 1 && !wall[i + n]) l.push(i + n);
        if (c > 0 && !wall[i - 1]) l.push(i - 1);
        if (c < n - 1 && !wall[i + 1]) l.push(i + 1);
        nbr[i] = l;
        vis[i] = [];
        continue;
      }
      whites.push(i);
      const l = [i];
      for (let k = r - 1; k >= 0 && !wall[k * n + c]; k--) l.push(k * n + c);
      for (let k = r + 1; k < n && !wall[k * n + c]; k++) l.push(k * n + c);
      for (let k = c - 1; k >= 0 && !wall[r * n + k]; k--) l.push(r * n + k);
      for (let k = c + 1; k < n && !wall[r * n + k]; k++) l.push(r * n + k);
      vis[i] = l;
      nbr[i] = [];
    }
  return { n, wall, whites, walls, vis, nbr };
}

const topoCache = new Map<string, Topo>();
export function topoOf(p: { n: number; wall: boolean[] }): Topo {
  const key = p.wall.map((w) => (w ? 1 : 0)).join('');
  let t = topoCache.get(key);
  if (!t) {
    t = buildTopo(p.n, p.wall);
    if (topoCache.size > 40) topoCache.clear();
    topoCache.set(key, t);
  }
  return t;
}

/** 基本の推論を行き止まりまで進める。矛盾したら false */
function propagate(T: Topo, clues: (number | null)[], s: Uint8Array): boolean {
  let changed = true;
  while (changed) {
    changed = false;
    // 照明から見えるマスには置けない
    for (const c of T.whites) {
      if (s[c] !== 1) continue;
      for (const v of T.vis[c]) {
        if (v === c) continue;
        if (s[v] === 1) return false;
        if (s[v] === 0) { s[v] = 2; changed = true; }
      }
    }
    // 壁の数字
    for (const w of T.walls) {
      const k = clues[w];
      if (k == null) continue;
      let cnt = 0, unk = 0;
      for (const v of T.nbr[w]) { if (s[v] === 1) cnt++; else if (s[v] === 0) unk++; }
      if (cnt > k || cnt + unk < k) return false;
      if (unk === 0) continue;
      if (cnt === k) {
        for (const v of T.nbr[w]) if (s[v] === 0) s[v] = 2;
        changed = true;
      } else if (cnt + unk === k) {
        for (const v of T.nbr[w]) if (s[v] === 0) s[v] = 1;
        changed = true;
      }
    }
    // 照らされていないマスの置き場所
    for (const c of T.whites) {
      let lit = false, cand = 0, at = -1;
      for (const v of T.vis[c]) {
        if (s[v] === 1) { lit = true; break; }
        if (s[v] === 0) { cand++; at = v; }
      }
      if (lit) continue;
      if (cand === 0) return false;
      if (cand === 1) { s[at] = 1; changed = true; }
    }
  }
  return true;
}

/** 仮置きを全マスに一巡する。決まったマスの数、矛盾が出たら 'bad' */
function trialPass(T: Topo, clues: (number | null)[], s: Uint8Array): number | 'bad' {
  let found = 0;
  for (const c of T.whites) {
    if (s[c] !== 0) continue;
    const a = s.slice();
    a[c] = 1;
    const aBad = !propagate(T, clues, a);
    const b = s.slice();
    b[c] = 2;
    const bBad = !propagate(T, clues, b);
    if (aBad && bBad) return 'bad';
    if (aBad || bBad) {
      s[c] = aBad ? 2 : 1;
      if (!propagate(T, clues, s)) return 'bad';
      found++;
    }
  }
  return found;
}

export interface SolveResult {
  solved: boolean;
  state: Uint8Array;
}

export function solveWith(T: Topo, clues: (number | null)[], level: Level, start?: ArrayLike<number>): SolveResult {
  const s = new Uint8Array(T.n * T.n);
  if (start) for (let i = 0; i < s.length; i++) s[i] = start[i];
  if (!propagate(T, clues, s)) return { solved: false, state: s };
  for (;;) {
    if (T.whites.every((c) => s[c] !== 0)) return { solved: true, state: s };
    if (level === 'basic') return { solved: false, state: s };
    const r = trialPass(T, clues, s);
    if (r === 'bad' || r === 0) return { solved: false, state: s };
  }
}

export function solve(p: Pick<Lamp, 'n' | 'wall' | 'clues'>, level: Level, start?: ArrayLike<number>): SolveResult {
  return solveWith(topoOf(p), p.clues, level, start);
}

/** 照らされているマス */
export function litCells(T: Topo, marks: ArrayLike<number>): Uint8Array {
  const lit = new Uint8Array(T.n * T.n);
  for (const c of T.whites) if (marks[c] === 1) for (const v of T.vis[c]) lit[v] = 1;
  return lit;
}

/** 互いを照らし合っている照明 */
export function conflicts(T: Topo, marks: ArrayLike<number>): number[] {
  const out: number[] = [];
  for (const c of T.whites) if (marks[c] === 1 && T.vis[c].some((v) => v !== c && marks[v] === 1)) out.push(c);
  return out;
}

/** 盤面が正しい答えか（すべて照らされ、照らし合いがなく、数字が合う） */
export function isSolved(p: Pick<Lamp, 'n' | 'wall' | 'clues'>, marks: ArrayLike<number>): boolean {
  const T = topoOf(p);
  const lit = litCells(T, marks);
  if (!T.whites.every((c) => lit[c])) return false;
  if (conflicts(T, marks).length) return false;
  return T.walls.every((w) => p.clues[w] == null || T.nbr[w].filter((v) => marks[v] === 1).length === p.clues[w]);
}

/** いまの印から、次に決まる一手を 1 つ探す（人が使う推論の順） */
export function nextStep(p: Pick<Lamp, 'n' | 'wall' | 'clues'>, marks: ArrayLike<number>): Step | null {
  const T = topoOf(p);
  const { clues } = p;
  const lit = litCells(T, marks);
  const free = (v: number) => marks[v] === 0 && !lit[v];
  // 壁：足りない分と置ける場所が同じ
  for (const w of T.walls) {
    const k = clues[w];
    if (k == null) continue;
    const cnt = T.nbr[w].filter((v) => marks[v] === 1).length;
    const unk = T.nbr[w].filter(free);
    if (unk.length && cnt + unk.length === k) return { cell: unk[0], value: 1, reason: 'wall-fill', wall: w };
  }
  // 照らされていないマスの置き場所が 1 か所
  for (const c of T.whites) {
    if (lit[c]) continue;
    const cand = T.vis[c].filter(free);
    if (cand.length === 1) return { cell: cand[0], value: 1, reason: 'only', target: c };
  }
  // 壁：数字がそろったので、残りには置かない
  for (const w of T.walls) {
    const k = clues[w];
    if (k == null) continue;
    const cnt = T.nbr[w].filter((v) => marks[v] === 1).length;
    const unk = T.nbr[w].filter(free);
    if (unk.length && cnt === k) return { cell: unk[0], value: 2, reason: 'wall-full', wall: w };
  }
  // 仮置き
  const s = Uint8Array.from(marks as ArrayLike<number>);
  for (const c of T.whites) {
    if (s[c] !== 0 || lit[c]) continue;
    const a = s.slice();
    a[c] = 1;
    if (!propagate(T, clues, a)) return { cell: c, value: 2, reason: 'trial' };
    const b = s.slice();
    b[c] = 2;
    if (!propagate(T, clues, b)) return { cell: c, value: 1, reason: 'trial' };
  }
  return null;
}

// ---------- 生成 ----------
function makeWalls(n: number, rng: () => number): boolean[] {
  const wall = new Array<boolean>(n * n).fill(false);
  const density = 0.15 + rng() * 0.09;
  for (let i = 0; i <= (n * n - 1) / 2; i++) {
    if (rng() < density) {
      wall[i] = true;
      wall[n * n - 1 - i] = true; // 180 度回転で対称
    }
  }
  return wall;
}

/** 順に見て、照らされていないマスに置く（置けるマスは必ず残るので、最後にはすべて照らされる） */
function placeLights(T: Topo, rng: () => number): number[] {
  const sol = new Array<number>(T.n * T.n).fill(0);
  const lit = new Uint8Array(T.n * T.n);
  for (const c of shuffle(T.whites, rng)) {
    if (lit[c]) continue;
    sol[c] = 1;
    for (const v of T.vis[c]) lit[v] = 1;
  }
  return sol;
}

const ROAST_SALT: Record<Roast, number> = { light: 0x1a2b, medium: 0x3c4d, dark: 0x5e6f };

export function generate(roast: Roast, seed: number): Lamp {
  const n = SIZE[roast];
  const rng = mulberry32((seed * 7919 + ROAST_SALT[roast]) >>> 0);
  let fallback: Lamp | null = null;
  for (let attempt = 0; attempt < 3000; attempt++) {
    const wall = makeWalls(n, rng);
    const T = buildTopo(n, wall);
    if (T.walls.length < n || T.whites.length < n * n * 0.6) continue;
    const solution = placeLights(T, rng);
    const clues: (number | null)[] = new Array(n * n).fill(null);
    for (const w of T.walls) clues[w] = T.nbr[w].filter((v) => solution[v] === 1).length;
    const level: Level = roast === 'dark' ? 'trial' : 'basic';
    if (!solveWith(T, clues, level).solved) continue;
    // 数字を減らす。やさしいは半分ほど残し、ほかはできるだけ減らす
    const order = shuffle(T.walls, rng);
    const budget = roast === 'light' ? Math.floor(order.length * 0.4) : order.length;
    let removed = 0;
    for (const w of order) {
      if (removed >= budget) break;
      const keep = clues[w];
      clues[w] = null;
      if (solveWith(T, clues, level).solved) removed++;
      else clues[w] = keep;
    }
    const left = clues.filter((x) => x != null).length;
    if (left < 2 && roast !== 'light') continue;
    const p: Lamp = { n, wall, clues, solution };
    fallback ??= p;
    // むずかしいは、基本の推論だけでは解けないものに限る
    if (roast === 'dark' && solveWith(T, clues, 'basic').solved) continue;
    return p;
  }
  return fallback!;
}

// ---------- ヒントで確定したマス ----------
/** 確定したマスの印（答えが照明なら 1、そうでなければ ・ = 2） */
export const fixedMark = (solution: ArrayLike<number | boolean>, c: number): 1 | 2 => (solution[c] ? 1 : 2);

/** 確定したマスの印を答えどおりにそろえる（それ以外はそのまま） */
export function keepFixed(marks: ArrayLike<number>, fixed: readonly number[], solution: ArrayLike<number | boolean>): number[] {
  const out = Array.from(marks);
  for (const c of fixed) out[c] = fixedMark(solution, c);
  return out;
}

/** 保存された fixed を読む。なければ []、おかしければ null */
export function readFixed(v: unknown, marks: ArrayLike<number>, solution: ArrayLike<number | boolean>): number[] | null {
  if (v === undefined) return [];
  if (!Array.isArray(v)) return null;
  const seen = new Set<number>();
  for (const c of v) {
    if (!Number.isInteger(c) || c < 0 || c >= solution.length || seen.has(c) || marks[c] !== fixedMark(solution, c)) return null;
    seen.add(c);
  }
  return v as number[];
}

/**
 * 今の盤面では、もう合わせられないところ（答えは使わない）。marks：1 = 照明、2 = 置かない印（・）
 *   walls：照明を置けるマスが足りず、数字に届かない壁（多すぎる壁も含む）
 *   dots：・をつけたマスのうち、もうどこからも照らせないマス
 */
export function lampClashes(T: Topo, clues: (number | null)[], marks: ArrayLike<number>): { walls: number[]; dots: number[] } {
  const lit = litCells(T, marks);
  const open = (v: number) => marks[v] !== 1 && marks[v] !== 2 && !lit[v];
  const walls: number[] = [];
  for (const w of T.walls) {
    const k = clues[w];
    if (k == null) continue;
    const on = T.nbr[w].filter((v) => marks[v] === 1).length;
    const room = T.nbr[w].filter(open).length;
    if (on > k || on + room < k) walls.push(w);
  }
  const dots = T.whites.filter((c) => marks[c] === 2 && !lit[c] && !T.vis[c].some(open));
  return { walls, dots };
}
