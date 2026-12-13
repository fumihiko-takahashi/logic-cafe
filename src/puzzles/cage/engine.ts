// 計算ブロック（枠の中の数字を計算で決める数字パズル）のエンジン。
// n×n の盤面に 1..n を入れる。各行・各列に同じ数字は 1 度だけ。
// 盤面は太わくの「枠」に分かれ、各枠には目標の数と計算（＋ − × ÷）が示される。
//   ＋ ×：枠の数字をすべて足す（かける）と目標になる。
//   − ÷：2 マスの枠だけ。大きい方から小さい方を引く（割る）と目標になる。
//   =  ：1 マスの枠。そのマスの数字が最初から決まっている。
//
// 解き方（propagate）は人が使う推論だけで進める。推論だけで最後まで解ければ、答えは 1 つに決まる。
//   basic：行・列で重ならない数字を消す／枠の計算が成り立つ組み合わせだけを残す／候補が 1 つのマスを決める
//   full ：basic に加えて、行・列の中で入る場所が 1 か所しかない数字を決める
import { mulberry32, shuffle } from '../../lib/random';
import type { Roast } from '../types';

export type Op = '+' | '-' | '*' | '/' | '=';
export interface Cage {
  /** マスの番号（行優先、昇順） */
  cells: number[];
  op: Op;
  target: number;
}
export interface Cagepuzzle {
  size: number;
  cages: Cage[];
  /** マス → 枠の番号 */
  cageOf: number[];
  solution: number[];
}
export type Level = 'basic' | 'full';

export const OP_SYMBOL: Record<Op, string> = { '+': '+', '-': '−', '*': '×', '/': '÷', '=': '' };

export function sizeForRoast(roast: Roast): number {
  return roast === 'light' ? 4 : roast === 'medium' ? 5 : 6;
}

/** 枠の見出し（例: 「12×」）。1 マスの枠は数字そのもの */
export function cageLabel(c: Cage): string {
  return c.op === '=' ? String(c.target) : `${c.target}${OP_SYMBOL[c.op]}`;
}

function holds(op: Op, target: number, vals: number[]): boolean {
  switch (op) {
    case '=': return vals[0] === target;
    case '+': return vals.reduce((a, b) => a + b, 0) === target;
    case '*': return vals.reduce((a, b) => a * b, 1) === target;
    case '-': return Math.abs(vals[0] - vals[1]) === target;
    case '/': {
      const hi = Math.max(vals[0], vals[1]), lo = Math.min(vals[0], vals[1]);
      return hi % lo === 0 && hi / lo === target;
    }
  }
}

/** 枠の計算が成り立っているか（全マスが埋まっているとき） */
export function cageHolds(c: Cage, grid: number[]): boolean {
  return holds(c.op, c.target, c.cells.map((i) => grid[i]));
}

export function isValidSolution(p: Cagepuzzle): boolean {
  const n = p.size;
  const g = p.solution;
  if (g.length !== n * n) return false;
  for (let i = 0; i < n; i++) {
    let r = 0, c = 0;
    for (let j = 0; j < n; j++) {
      r |= 1 << g[i * n + j];
      c |= 1 << g[j * n + i];
    }
    if (r !== (1 << (n + 1)) - 2 || c !== (1 << (n + 1)) - 2) return false;
  }
  return p.cages.every((c) => cageHolds(c, g));
}

// ---------- 推論 ----------
const bits = (m: number) => {
  let c = 0;
  while (m) { m &= m - 1; c++; }
  return c;
};
const single = (m: number) => m !== 0 && (m & (m - 1)) === 0;
const valueOf = (m: number) => 31 - Math.clz32(m);

/** 枠の計算が成り立つ組み合わせを数え上げ、各マスに残る候補を返す。組み合わせがなければ null */
function cageUnion(cage: Cage, cands: ArrayLike<number>, n: number): number[] | null {
  const { cells, op, target } = cage;
  const k = cells.length;
  const vals = new Array<number>(k);
  const acc = new Array<number>(k).fill(0);
  let found = false;
  const rec = (i: number, sum: number, prod: number) => {
    if (i === k) {
      if (op === '+' ? sum === target : op === '*' ? prod === target : holds(op, target, vals)) {
        found = true;
        for (let j = 0; j < k; j++) acc[j] |= 1 << vals[j];
      }
      return;
    }
    const m = cands[cells[i]];
    const ri = Math.floor(cells[i] / n), ci = cells[i] % n;
    for (let v = 1; v <= n; v++) {
      if (!(m & (1 << v))) continue;
      let clash = false;
      for (let j = 0; j < i; j++) {
        if (vals[j] === v && (Math.floor(cells[j] / n) === ri || cells[j] % n === ci)) { clash = true; break; }
      }
      if (clash) continue;
      if (op === '+' && sum + v > target) continue;
      if (op === '*' && target % (prod * v) !== 0) continue;
      vals[i] = v;
      rec(i + 1, sum + v, prod * v);
    }
  };
  rec(0, 0, 1);
  return found ? acc : null;
}

/** 候補（ビット）の表を、推論だけで絞り込む。矛盾したら false */
export function propagate(p: Cagepuzzle, cands: Uint8Array, level: Level): boolean {
  const n = p.size;
  const full = (1 << (n + 1)) - 2;
  for (let changed = true; changed;) {
    changed = false;
    for (const cage of p.cages) {
      const u = cageUnion(cage, cands, n);
      if (!u) return false;
      cage.cells.forEach((cell, j) => {
        const nm = cands[cell] & u[j];
        if (nm !== cands[cell]) { cands[cell] = nm; changed = true; }
      });
    }
    for (let i = 0; i < n * n; i++) {
      if (!cands[i]) return false;
      if (single(cands[i])) {
        const r = Math.floor(i / n), c = i % n;
        for (let k = 0; k < n; k++) {
          for (const j of [r * n + k, k * n + c]) {
            if (j !== i && (cands[j] & cands[i])) {
              cands[j] &= ~cands[i];
              if (!cands[j]) return false;
              changed = true;
            }
          }
        }
      }
    }
    if (level === 'full') {
      for (let line = 0; line < 2 * n; line++) {
        const cellAt = (k: number) => (line < n ? line * n + k : k * n + (line - n));
        let seen = 0, twice = 0;
        for (let k = 0; k < n; k++) { const m = cands[cellAt(k)]; twice |= seen & m; seen |= m; }
        if (seen !== full) return false;
        const once = seen & ~twice;
        if (once) {
          for (let k = 0; k < n; k++) {
            const j = cellAt(k);
            const m = cands[j] & once;
            if (m && cands[j] !== m) {
              if (!single(m)) return false;
              cands[j] = m;
              changed = true;
            }
          }
        }
      }
    }
  }
  return true;
}

export function initialCands(p: Cagepuzzle): Uint8Array {
  return new Uint8Array(p.size * p.size).fill((1 << (p.size + 1)) - 2);
}

export function logicalSolve(p: Cagepuzzle, level: Level): { solved: boolean; grid: number[] } {
  const c = initialCands(p);
  const ok = propagate(p, c, level);
  const solved = ok && Array.from(c).every(single);
  return { solved, grid: Array.from(c, (m) => (single(m) ? valueOf(m) : 0)) };
}

/** 解の数（limit まで数える）。推論 + 場合分け */
export function countSolutions(p: Cagepuzzle, limit = 2): number {
  let count = 0;
  const rec = (cands: Uint8Array) => {
    if (count >= limit) return;
    if (!propagate(p, cands, 'full')) return;
    let best = -1, bc = 99;
    for (let i = 0; i < cands.length; i++) {
      const b = bits(cands[i]);
      if (b > 1 && b < bc) { bc = b; best = i; }
    }
    if (best < 0) { count++; return; }
    for (let v = 1; v <= p.size; v++) {
      if (!(cands[best] & (1 << v))) continue;
      const next = cands.slice();
      next[best] = 1 << v;
      rec(next);
    }
  };
  rec(initialCands(p));
  return count;
}

// ---------- 生成 ----------
function latinSquare(n: number, rng: () => number): number[] {
  const g = new Array<number>(n * n).fill(0);
  const rec = (i: number): boolean => {
    if (i === n * n) return true;
    const r = Math.floor(i / n), c = i % n;
    for (const v of shuffle(Array.from({ length: n }, (_, k) => k + 1), rng)) {
      let ok = true;
      for (let k = 0; k < c && ok; k++) if (g[r * n + k] === v) ok = false;
      for (let k = 0; k < r && ok; k++) if (g[k * n + c] === v) ok = false;
      if (!ok) continue;
      g[i] = v;
      if (rec(i + 1)) return true;
    }
    g[i] = 0;
    return false;
  };
  rec(0);
  return g;
}

interface Profile {
  /** 枠の大きさ 1,2,3,4 の重み */
  sizes: [number, number, number, number];
  /** 2 マスの枠の計算の重み（＋ − × ÷） */
  two: [number, number, number, number];
  /** 3 マス以上の枠で × を選ぶ確率 */
  mul: number;
}
const PROFILE: Record<Roast, Profile> = {
  light: { sizes: [3, 5, 3, 0], two: [6, 2.5, 1.5, 0], mul: 0.1 },
  medium: { sizes: [2, 6, 4, 1], two: [3, 2.5, 2.5, 2], mul: 0.45 },
  dark: { sizes: [1, 3.5, 4.5, 2], two: [3, 2.5, 2.5, 2], mul: 0.5 },
};

function pick(weights: number[], rng: () => number): number {
  let t = weights.reduce((a, b) => a + b, 0) * rng();
  for (let i = 0; i < weights.length; i++) {
    t -= weights[i];
    if (t < 0) return i;
  }
  return weights.length - 1;
}

function partition(n: number, sol: number[], prof: Profile, rng: () => number): Cage[] {
  const owner = new Array<number>(n * n).fill(-1);
  const cages: Cage[] = [];
  for (const start of shuffle(Array.from({ length: n * n }, (_, i) => i), rng)) {
    if (owner[start] >= 0) continue;
    const want = pick(prof.sizes, rng) + 1;
    const cells = [start];
    owner[start] = cages.length;
    while (cells.length < want) {
      const opts: number[] = [];
      for (const c of cells) {
        const r = Math.floor(c / n), col = c % n;
        if (r > 0) opts.push(c - n);
        if (r < n - 1) opts.push(c + n);
        if (col > 0) opts.push(c - 1);
        if (col < n - 1) opts.push(c + 1);
      }
      const free = opts.filter((x) => owner[x] < 0);
      if (!free.length) break;
      const nx = free[Math.floor(rng() * free.length)];
      owner[nx] = cages.length;
      cells.push(nx);
    }
    cells.sort((a, b) => a - b);
    const vals = cells.map((c) => sol[c]);
    let op: Op, target: number;
    if (cells.length === 1) {
      op = '=';
      target = vals[0];
    } else if (cells.length === 2) {
      const [a, b] = vals;
      const w = prof.two.slice();
      if (Math.max(a, b) % Math.min(a, b) !== 0) w[3] = 0;
      op = (['+', '-', '*', '/'] as Op[])[pick(w, rng)];
      target = op === '+' ? a + b : op === '-' ? Math.abs(a - b) : op === '*' ? a * b : Math.max(a, b) / Math.min(a, b);
    } else {
      op = rng() < prof.mul ? '*' : '+';
      target = op === '+' ? vals.reduce((x, y) => x + y, 0) : vals.reduce((x, y) => x * y, 1);
    }
    cages.push({ cells, op, target });
  }
  return cages;
}

function build(n: number, solution: number[], cages: Cage[]): Cagepuzzle {
  const cageOf = new Array<number>(n * n);
  cages.forEach((c, k) => c.cells.forEach((i) => (cageOf[i] = k)));
  return { size: n, cages, cageOf, solution };
}

const cache = new Map<string, Cagepuzzle>();

/** 同じ（難しさ, シード）なら必ず同じ問題を返す。答えは 1 つに決まる */
export function generate(roast: Roast, seed: number): Cagepuzzle {
  const key = `${roast}-${seed >>> 0}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const n = sizeForRoast(roast);
  const rng = mulberry32((seed >>> 0) * 2654435761 + n);
  const prof = PROFILE[roast];
  let result: Cagepuzzle | null = null;
  for (let round = 0; !result; round++) {
    const sol = latinSquare(n, rng);
    for (let k = 0; k < 40 && !result; k++) {
      const p = build(n, sol, partition(n, sol, prof, rng));
      const single1 = p.cages.filter((c) => c.cells.length === 1).length;
      if (roast === 'dark' && single1 > 3) continue;
      if (roast === 'light' && (single1 < 2 || single1 > 6)) continue;
      const basic = logicalSolve(p, 'basic').solved;
      const full = basic || logicalSolve(p, 'full').solved;
      const good = roast === 'dark' ? full && !basic : roast === 'medium' ? full : basic;
      // 60 回試して見つからなければ、答えが 1 つであることだけを条件にゆるめる
      if (good || (round >= 3 && full)) result = p;
    }
  }
  cache.set(key, result);
  if (cache.size > 40) cache.delete(cache.keys().next().value as string);
  return result;
}

// ---------- ヒント ----------
export interface Step {
  cell: number;
  value: number;
  reason: 'rowcol' | 'cage' | 'hidden-row' | 'hidden-col' | 'deep';
  /** reason が cage のときの枠 */
  cage?: number;
}

/** 今の盤面（0 = 空き。1 マスの枠は埋めておく）から、次に確実に決まる 1 マスを探す */
export function nextStep(p: Cagepuzzle, grid: number[]): Step | null {
  const n = p.size;
  const full = (1 << (n + 1)) - 2;
  const base = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) {
    if (grid[i]) { base[i] = 1 << grid[i]; continue; }
    let m = full;
    const r = Math.floor(i / n), c = i % n;
    for (let k = 0; k < n; k++) {
      if (grid[r * n + k]) m &= ~(1 << grid[r * n + k]);
      if (grid[k * n + c]) m &= ~(1 << grid[k * n + c]);
    }
    base[i] = m;
  }
  const empty = (i: number) => grid[i] === 0;
  // 1. 行と列だけで決まる
  for (let i = 0; i < n * n; i++) if (empty(i) && single(base[i])) return { cell: i, value: valueOf(base[i]), reason: 'rowcol' };
  // 2. 1 つの枠の計算だけで決まる（空きの少ない枠から）
  const order = p.cages.map((_, k) => k).sort((a, b) => p.cages[a].cells.filter(empty).length - p.cages[b].cells.filter(empty).length);
  const once = base.slice();
  for (const k of order) {
    const cage = p.cages[k];
    const u = cageUnion(cage, base, n);
    if (!u) return null;
    for (let j = 0; j < cage.cells.length; j++) {
      const cell = cage.cells[j];
      const m = base[cell] & u[j];
      once[cell] &= m;
      if (empty(cell) && single(m)) return { cell, value: valueOf(m), reason: 'cage', cage: k };
    }
  }
  // 3. 行・列の中で入る場所が 1 か所だけの数字
  for (let line = 0; line < 2 * n; line++) {
    const cellAt = (k: number) => (line < n ? line * n + k : k * n + (line - n));
    for (let v = 1; v <= n; v++) {
      let at = -1, cnt = 0, placed = false;
      for (let k = 0; k < n; k++) {
        const j = cellAt(k);
        if (grid[j] === v) placed = true;
        else if (empty(j) && (once[j] & (1 << v))) { cnt++; at = j; }
      }
      if (!placed && cnt === 1) return { cell: at, value: v, reason: line < n ? 'hidden-row' : 'hidden-col' };
    }
  }
  // 4. 全部を組み合わせた推論
  const c = base.slice();
  if (propagate(p, c, 'full')) {
    for (let i = 0; i < n * n; i++) if (empty(i) && single(c[i])) return { cell: i, value: valueOf(c[i]), reason: 'deep' };
  }
  return null;
}

/** 1 マスの枠を埋めた、遊び始めの盤面 */
export function startGrid(p: Cagepuzzle): number[] {
  const g = new Array<number>(p.size * p.size).fill(0);
  for (const c of p.cages) if (c.op === '=') g[c.cells[0]] = c.target;
  return g;
}
