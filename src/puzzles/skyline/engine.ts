// 見えるビル（スカイスクレイパー系）のエンジン。
// n × n のマスに高さ 1〜n のビルを建てる。どの行・列にも同じ高さは 1 つずつ。
// 盤面の外の数字は、その位置から行（列）を見たときに見えるビルの数（手前の高いビルに隠れたビルは見えない）。
//
// マスの番号は行優先（r * n + c）。外の数字は top[c]・bottom[c]・left[r]・right[r]、0 は数字なし。
//
// 解き方（solve）は人が使う推論だけで進める。推論だけで最後まで解ければ、答えは 1 つに決まる。
//   基本：外の数字から入らない高さを除く（数字 1 なら手前は n、数字 n なら 1, 2, …, n と並ぶ、
//         数字 k なら手前から d 番目（0 から数える）のマスは n - k + 1 + d より高くできない）、
//         同じ行・列の高さを除く、候補が 1 つのマス、行・列で入る場所が 1 か所の高さ
//   並べ方：外の数字がある行・列について、ありうる並べ方を書き出し、どの並べ方にも出てこない高さを除く
import { mulberry32, shuffle } from '../../lib/random';
import type { Roast } from '../types';

export interface Clues {
  top: number[];
  bottom: number[];
  left: number[];
  right: number[];
}

export interface Skyline {
  n: number;
  clues: Clues;
  /** 最初から入っている高さ（0 = 空き）。外の数字だけでは推論で決めきれないときに足す */
  givens: number[];
  solution: number[];
}

export type Level = 'basic' | 'line';
export const SIZE: Record<Roast, number> = { light: 4, medium: 5, dark: 6 };

export type StepReason = 'naked' | 'hidden-row' | 'hidden-col' | 'line';
export interface Step {
  cell: number;
  value: number;
  reason: StepReason;
  /** line のとき、並べ方を書き出した行（'row'）か列（'col'）と、その番号 */
  line?: { kind: 'row' | 'col'; index: number };
}

/** 見えるビルの数 */
export function visible(heights: number[]): number {
  let max = 0, k = 0;
  for (const h of heights) if (h > max) { max = h; k++; }
  return k;
}

const rowCells = (n: number, r: number) => Array.from({ length: n }, (_, c) => r * n + c);
const colCells = (n: number, c: number) => Array.from({ length: n }, (_, r) => r * n + c);

export function cluesOf(n: number, grid: number[]): Clues {
  const line = (cells: number[]) => cells.map((i) => grid[i]);
  return {
    top: Array.from({ length: n }, (_, c) => visible(line(colCells(n, c)))),
    bottom: Array.from({ length: n }, (_, c) => visible(line(colCells(n, c)).reverse())),
    left: Array.from({ length: n }, (_, r) => visible(line(rowCells(n, r)))),
    right: Array.from({ length: n }, (_, r) => visible(line(rowCells(n, r)).reverse())),
  };
}

/** 盤面がすべて埋まり、行・列の重なりがなく、外の数字に合っているか */
export function isSolved(n: number, clues: Clues, grid: number[]): boolean {
  if (grid.length !== n * n || grid.some((v) => !Number.isInteger(v) || v < 1 || v > n)) return false;
  for (let k = 0; k < n; k++) {
    if (new Set(rowCells(n, k).map((i) => grid[i])).size !== n) return false;
    if (new Set(colCells(n, k).map((i) => grid[i])).size !== n) return false;
  }
  const got = cluesOf(n, grid);
  return (['top', 'bottom', 'left', 'right'] as const).every((s) => clues[s].every((v, k) => !v || v === got[s][k]));
}

// ---------- ルールに合わないところ ----------
export interface Clash {
  /** 同じ行・列に同じ高さが入っているマス */
  cells: number[];
  /** 今の盤面では、もう合わせられない外の数字 */
  clues: Record<keyof Clues, boolean[]>;
}

/**
 * 端から見た並び（0 = 空き）が、外の数字 k に合わせられないか。
 * 書きこんだ高さだけから、はっきり言えることだけで決める（答えは使わない）。
 *   ・端から続けて埋まっているところで、もう k より多く見えている
 *   ・端から続けて埋まっているところに n があれば、見える数はそこで決まる
 *   ・n が手前から d 番目（0 から数える）にあれば、見えるのは多くて d + 1
 */
export function clueBroken(n: number, k: number, line: number[]): boolean {
  if (!k) return false;
  let max = 0, seen = 0, d = 0;
  for (; d < line.length && line[d]; d++) if (line[d] > max) { max = line[d]; seen++; }
  const low = seen + (max === n ? 0 : 1);
  const at = line.indexOf(n);
  const high = max === n ? seen : at >= 0 ? at + 1 : n;
  return k < low || k > high;
}

export function clashes(n: number, clues: Clues, grid: number[]): Clash {
  const cells = new Set<number>();
  for (let k = 0; k < n; k++) {
    for (const line of [rowCells(n, k), colCells(n, k)]) {
      for (const i of line) {
        if (grid[i] && line.some((j) => j !== i && grid[j] === grid[i])) cells.add(i);
      }
    }
  }
  const of = (cells: number[]) => cells.map((i) => grid[i] || 0);
  const side = (s: keyof Clues, line: (k: number) => number[]) => clues[s].map((v, k) => clueBroken(n, v, of(line(k))));
  return {
    cells: [...cells].sort((a, b) => a - b),
    clues: {
      top: side('top', (c) => colCells(n, c)),
      bottom: side('bottom', (c) => colCells(n, c).reverse()),
      left: side('left', (r) => rowCells(n, r)),
      right: side('right', (r) => rowCells(n, r).reverse()),
    },
  };
}

// ---------- 推論 ----------
const bit = (v: number) => 1 << v;
const popcount = (m: number) => { let k = 0; while (m) { m &= m - 1; k++; } return k; };
const lowest = (m: number) => 31 - Math.clz32(m & -m);

/** 行・列ごとの、端から見たマスの並びと、その両端の数字 */
interface Line { kind: 'row' | 'col'; index: number; cells: number[]; a: number; b: number }
function linesOf(n: number, clues: Clues): Line[] {
  const out: Line[] = [];
  for (let r = 0; r < n; r++) out.push({ kind: 'row', index: r, cells: rowCells(n, r), a: clues.left[r], b: clues.right[r] });
  for (let c = 0; c < n; c++) out.push({ kind: 'col', index: c, cells: colCells(n, c), a: clues.top[c], b: clues.bottom[c] });
  return out;
}

class Solver {
  cands: number[];
  placed: number[];
  ok = true;
  readonly lines: Line[];
  constructor(readonly n: number, clues: Clues, givens: number[]) {
    const all = ((1 << (n + 1)) - 1) & ~1;
    this.cands = new Array(n * n).fill(all);
    this.placed = new Array(n * n).fill(0);
    this.lines = linesOf(n, clues);
    // 外の数字から、入らない高さを除く
    for (const L of this.lines) {
      for (const [k, cells] of [[L.a, L.cells], [L.b, L.cells.slice().reverse()]] as [number, number[]][]) {
        if (!k) continue;
        cells.forEach((i, d) => {
          const max = k === 1 ? (d === 0 ? n : n - 1) : n - k + 1 + d;
          let m = 0;
          for (let v = 1; v <= Math.min(n, max); v++) m |= bit(v);
          if (k === 1 && d === 0) m = bit(n);
          this.cands[i] &= m;
        });
      }
    }
    givens.forEach((v, i) => v && this.place(i, v));
  }

  peers(i: number): number[] {
    const n = this.n, r = Math.floor(i / n), c = i % n;
    return [...rowCells(n, r), ...colCells(n, c)].filter((j) => j !== i);
  }

  place(i: number, v: number) {
    if (!(this.cands[i] & bit(v))) { this.ok = false; return; }
    this.cands[i] = bit(v);
    this.placed[i] = v;
    for (const j of this.peers(i)) {
      if (this.placed[j] === v) { this.ok = false; return; }
      this.cands[j] &= ~bit(v);
      if (!this.cands[j]) this.ok = false;
    }
  }

  /** 基本の推論で決まるマスを 1 つ見つける */
  single(): Step | null {
    const n = this.n;
    for (let i = 0; i < n * n; i++) if (!this.placed[i] && popcount(this.cands[i]) === 1) return { cell: i, value: lowest(this.cands[i]), reason: 'naked' };
    for (const L of this.lines) {
      for (let v = 1; v <= n; v++) {
        if (L.cells.some((i) => this.placed[i] === v)) continue;
        const at = L.cells.filter((i) => this.cands[i] & bit(v));
        if (at.length === 0) { this.ok = false; return null; }
        if (at.length === 1) return { cell: at[0], value: v, reason: L.kind === 'row' ? 'hidden-row' : 'hidden-col' };
      }
    }
    return null;
  }

  /** 並べ方を書き出して、候補を減らす。減ったら、その行・列を返す */
  lineStep(): Line | null {
    for (const L of this.lines) {
      if (L.cells.every((i) => this.placed[i])) continue;
      const seen = new Array(this.n).fill(0);
      let any = false;
      const cur: number[] = [];
      const used = new Array(this.n + 1).fill(false);
      const dfs = (d: number, max: number, vis: number) => {
        if (L.a && vis > L.a) return;
        if (d === this.n) {
          if (L.a && vis !== L.a) return;
          if (L.b && visible(cur.slice().reverse()) !== L.b) return;
          any = true;
          cur.forEach((v, k) => (seen[k] |= bit(v)));
          return;
        }
        // 残りで一番高いビルが見えても届かないなら打ち切る
        if (L.a && vis + (this.n - d) < L.a) return;
        const m = this.cands[L.cells[d]];
        for (let v = 1; v <= this.n; v++) {
          if (used[v] || !(m & bit(v))) continue;
          used[v] = true;
          cur.push(v);
          dfs(d + 1, Math.max(max, v), vis + (v > max ? 1 : 0));
          cur.pop();
          used[v] = false;
        }
      };
      dfs(0, 0, 0);
      if (!any) { this.ok = false; return null; }
      let changed = false;
      L.cells.forEach((i, k) => {
        const m = this.cands[i] & seen[k];
        if (m !== this.cands[i]) { this.cands[i] = m; changed = true; }
      });
      if (changed) return L;
    }
    return null;
  }

  /** 次に決まるマス。並べ方を使ったときは、最後に使った行・列を添える */
  next(level: Level): Step | null {
    let used: Line | null = null;
    for (;;) {
      if (!this.ok) return null;
      const s = this.single();
      if (s) return used ? { ...s, reason: 'line', line: { kind: used.kind, index: used.index } } : s;
      if (!this.ok || level === 'basic') return null;
      const L = this.lineStep();
      if (!L) return null;
      used = L;
    }
  }

  get done() { return this.placed.every((v) => v > 0); }
}

/** 推論だけで解く。解けたら答え、行き詰まったら null。usedLine は並べ方の推論を使ったか */
export function solve(n: number, clues: Clues, level: Level, givens: number[] = []): { grid: number[]; usedLine: boolean } | null {
  const s = new Solver(n, clues, givens.length ? givens : new Array<number>(n * n).fill(0));
  let usedLine = false;
  while (s.ok && !s.done) {
    const st = s.next(level);
    if (!st) return null;
    if (st.reason === 'line') usedLine = true;
    s.place(st.cell, st.value);
  }
  return s.ok ? { grid: s.placed, usedLine } : null;
}

/** いまの盤面（正しい数字だけを入れたもの）から、次に決まるマス */
export function nextStep(n: number, clues: Clues, grid: number[]): Step | null {
  const s = new Solver(n, clues, grid);
  return s.ok ? s.next('line') : null;
}

// ---------- 問題を作る ----------
function latin(n: number, rng: () => number): number[] {
  const g = new Array(n * n).fill(0);
  const fill = (i: number): boolean => {
    if (i === n * n) return true;
    const r = Math.floor(i / n), c = i % n;
    for (const v of shuffle(Array.from({ length: n }, (_, k) => k + 1), rng)) {
      let clash = false;
      for (let k = 0; k < c && !clash; k++) if (g[r * n + k] === v) clash = true;
      for (let k = 0; k < r && !clash; k++) if (g[k * n + c] === v) clash = true;
      if (clash) continue;
      g[i] = v;
      if (fill(i + 1)) return true;
    }
    g[i] = 0;
    return false;
  };
  fill(0);
  return g;
}

/** 残す外の数字の数の下限（多いほどやさしい） */
const FLOOR: Record<Roast, number> = { light: 9, medium: 11, dark: 0 };
const LEVEL: Record<Roast, Level> = { light: 'basic', medium: 'line', dark: 'line' };

type Side = keyof Clues;
const SIDES: Side[] = ['top', 'bottom', 'left', 'right'];
const count = (c: Clues) => SIDES.reduce((a, s) => a + c[s].filter(Boolean).length, 0);

export function generate(roast: Roast, seed: number): Skyline {
  const n = SIZE[roast];
  const rng = mulberry32((seed ^ 0x736b796c) >>> 0);
  const level = LEVEL[roast];
  let fallback: Skyline | null = null;
  for (let attempt = 0; attempt < 30; attempt++) {
    const solution = latin(n, rng);
    const clues = cluesOf(n, solution);
    const givens = new Array<number>(n * n).fill(0);
    // 外の数字だけで決めきれなければ、決めきれるまでマスを 1 つずつ埋めておく
    for (const i of shuffle(Array.from({ length: n * n }, (_, k) => k), rng)) {
      if (solve(n, clues, level, givens)) break;
      givens[i] = solution[i];
    }
    // 最初から入っている高さを、推論で解ける限り減らす。そのあと外の数字も減らす（主役は外の数字なので、先に高さを減らす）
    for (const i of shuffle(Array.from({ length: n * n }, (_, k) => k), rng)) {
      if (!givens[i]) continue;
      givens[i] = 0;
      if (!solve(n, clues, level, givens)) givens[i] = solution[i];
    }
    const slots = shuffle(SIDES.flatMap((s) => Array.from({ length: n }, (_, k) => [s, k] as [Side, number])), rng);
    for (const [s, k] of slots) {
      if (count(clues) <= FLOOR[roast]) break;
      const keep = clues[s][k];
      clues[s][k] = 0;
      if (!solve(n, clues, level, givens)) clues[s][k] = keep;
    }
    const pz = { n, clues, givens, solution };
    // むずかしいは、並べ方の推論が要るものだけ
    if (roast === 'dark' && solve(n, clues, 'basic', givens)) { fallback ??= pz; continue; }
    return pz;
  }
  // ここには来ないはずだが、念のための逃げ道
  return fallback!;
}
