// ノノグラムのエンジン。
// 盤面は n × n（行優先の平たい配列）。マスの状態：-1 = 未定、0 = 空き（×）、1 = 塗る。
// 1 本の線（行か列）ごとに「数字どおりに並べられる並べ方」をすべて考え、
// どの並べ方でも同じになるマスを確定する（ライン解法）。これを繰り返して最後まで解ければ、答えは 1 つに決まる。
import { mulberry32 } from '../../lib/random';
import type { Roast } from '../types';

export const SIZE: Record<Roast, number> = { light: 5, medium: 10, dark: 12 };

export interface Clues {
  rows: number[][];
  cols: number[][];
}

export interface Nonogram {
  n: number;
  clues: Clues;
  /** 答え（1 = 塗る） */
  solution: number[];
}

export interface Step {
  cell: number;
  value: 0 | 1;
  axis: 'row' | 'col';
  /** 0 始まりの行番号・列番号 */
  index: number;
}

/** 1 本の線の数字を求める。空の線は [] */
export function lineClue(line: ArrayLike<number>): number[] {
  const out: number[] = [];
  let run = 0;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === 1) run++;
    else if (run) {
      out.push(run);
      run = 0;
    }
  }
  if (run) out.push(run);
  return out;
}

export function cluesOf(n: number, solution: ArrayLike<number>): Clues {
  const rows: number[][] = [];
  const cols: number[][] = [];
  for (let i = 0; i < n; i++) {
    const r: number[] = [];
    const c: number[] = [];
    for (let j = 0; j < n; j++) {
      r.push(solution[i * n + j]);
      c.push(solution[j * n + i]);
    }
    rows.push(lineClue(r));
    cols.push(lineClue(c));
  }
  return { rows, cols };
}

/**
 * 1 本の線を解く。cells は -1 / 0 / 1。数字に合うすべての並べ方で同じ値になるマスを返す（違うマスは -1 のまま）。
 * 矛盾する（並べ方が 1 つもない）ときは null。
 */
export function solveLine(clue: number[], cells: ArrayLike<number>): Int8Array | null {
  const n = cells.length;
  const k = clue.length;
  const W = k + 1;
  // f[i * W + j]：先頭 i マスに、先頭 j 個のブロックがちょうど収まる
  const f = new Uint8Array((n + 1) * W);
  // g[i * W + j]：i マス目以降に、j 個目以降のブロックがちょうど収まる
  const g = new Uint8Array((n + 2) * W);
  f[0] = 1;
  for (let i = 1; i <= n; i++) {
    for (let j = 0; j <= k; j++) {
      let ok = cells[i - 1] !== 1 && f[(i - 1) * W + j] === 1;
      if (!ok && j > 0) {
        const len = clue[j - 1];
        const s = i - len;
        if (s >= 0) {
          let free = true;
          for (let t = s; t < i; t++) if (cells[t] === 0) free = false;
          if (free) ok = s === 0 ? j === 1 : cells[s - 1] !== 1 && f[(s - 1) * W + (j - 1)] === 1;
        }
      }
      f[i * W + j] = ok ? 1 : 0;
    }
  }
  g[n * W + k] = 1;
  for (let i = n - 1; i >= 0; i--) {
    for (let j = 0; j <= k; j++) {
      let ok = cells[i] !== 1 && g[(i + 1) * W + j] === 1;
      if (!ok && j < k) {
        const e = i + clue[j];
        if (e <= n) {
          let free = true;
          for (let t = i; t < e; t++) if (cells[t] === 0) free = false;
          if (free) ok = e === n ? j === k - 1 : cells[e] !== 1 && g[(e + 1) * W + (j + 1)] === 1;
        }
      }
      g[i * W + j] = ok ? 1 : 0;
    }
  }
  if (!f[n * W + k]) return null;
  const canFill = new Int16Array(n + 1);
  const canEmpty = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    if (cells[p] === 1) continue;
    for (let j = 0; j <= k; j++) {
      if (f[p * W + j] && g[(p + 1) * W + j]) {
        canEmpty[p] = 1;
        break;
      }
    }
  }
  for (let j = 0; j < k; j++) {
    const len = clue[j];
    for (let s = 0; s + len <= n; s++) {
      const e = s + len;
      let ok = s === 0 ? j === 0 : cells[s - 1] !== 1 && f[(s - 1) * W + j] === 1;
      if (ok) ok = e === n ? j === k - 1 : cells[e] !== 1 && g[(e + 1) * W + (j + 1)] === 1;
      if (ok) for (let t = s; t < e; t++) if (cells[t] === 0) ok = false;
      if (ok) {
        canFill[s]++;
        canFill[e]--;
      }
    }
  }
  const out = new Int8Array(n);
  let cover = 0;
  for (let p = 0; p < n; p++) {
    cover += canFill[p];
    const fill = cover > 0 && cells[p] !== 0;
    const empty = canEmpty[p] === 1 || cells[p] === 0;
    if (fill && !empty) out[p] = 1;
    else if (empty && !fill) out[p] = 0;
    else out[p] = -1;
    if (!fill && !empty) return null;
  }
  return out;
}

export interface SolveResult {
  solved: boolean;
  /** 解けたところまでの盤面（-1 = 未定） */
  grid: Int8Array;
}

/** 行と列のライン解法を、変化がなくなるまで繰り返す */
export function solve(n: number, clues: Clues, start?: ArrayLike<number>): SolveResult {
  const grid = new Int8Array(n * n).fill(-1);
  if (start) for (let i = 0; i < grid.length; i++) grid[i] = start[i];
  const line = new Int8Array(n);
  let changed = true;
  while (changed) {
    changed = false;
    for (const axis of [0, 1]) {
      for (let a = 0; a < n; a++) {
        for (let b = 0; b < n; b++) line[b] = grid[axis === 0 ? a * n + b : b * n + a];
        const res = solveLine(axis === 0 ? clues.rows[a] : clues.cols[a], line);
        if (!res) return { solved: false, grid };
        for (let b = 0; b < n; b++) {
          if (res[b] !== line[b]) {
            grid[axis === 0 ? a * n + b : b * n + a] = res[b];
            changed = true;
          }
        }
      }
    }
  }
  return { solved: grid.every((x) => x >= 0), grid };
}

/**
 * 今の盤面（marks：-1 / 0 = × / 1 = 塗る）から、1 本の線だけで確実に決まるマスを 1 つ返す。
 * 塗るマスを優先し、なければ × をつけられるマス。マークが正しいことが前提。
 */
export function nextStep(n: number, clues: Clues, marks: ArrayLike<number>): Step | null {
  const line = new Int8Array(n);
  let cross: Step | null = null;
  for (const axis of [0, 1] as const) {
    for (let a = 0; a < n; a++) {
      const at = (b: number) => (axis === 0 ? a * n + b : b * n + a);
      for (let b = 0; b < n; b++) line[b] = marks[at(b)];
      const res = solveLine(axis === 0 ? clues.rows[a] : clues.cols[a], line);
      if (!res) continue;
      for (let b = 0; b < n; b++) {
        if (marks[at(b)] >= 0 || res[b] < 0) continue;
        const step: Step = { cell: at(b), value: res[b] as 0 | 1, axis: axis === 0 ? 'row' : 'col', index: a };
        if (step.value === 1) return step;
        cross ??= step;
      }
    }
  }
  return cross;
}

/** 全部の線で、塗ったマスが数字どおりか */
export function lineOk(clue: number[], line: ArrayLike<number>): boolean {
  const got = lineClue(line);
  return got.length === clue.length && got.every((x, i) => x === clue[i]);
}

// ---------- 自動生成 ----------
const DENSITY: Record<Roast, number> = { light: 0.5, medium: 0.44, dark: 0.42 };
/** 1 本の線の数字の個数の上限（盤面を狭い画面に収めるため） */
const MAX_RUNS: Record<Roast, number> = { light: 3, medium: 5, dark: 4 };
/** 行（左の欄の幅になる）の数字の個数の上限。12×12 でも 320px の画面で 1 マス 20px 以上にするため */
const MAX_ROW_RUNS: Record<Roast, number> = { light: 3, medium: 4, dark: 3 };

function pattern(n: number, roast: Roast, rng: () => number): number[] {
  const cells = new Array<number>(n * n);
  const d = DENSITY[roast];
  const sym = roast !== 'light' && rng() < 0.5 ? (rng() < 0.5 ? 'lr' : 'both') : 'none';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) cells[r * n + c] = rng() < d ? 1 : 0;
  // かたまりを作るため、まわりに合わせてならす（1 〜 2 回）
  const rounds = roast === 'light' ? 1 : 1 + Math.floor(rng() * 2);
  for (let t = 0; t < rounds; t++) {
    const prev = cells.slice();
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        let sum = 0, cnt = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const rr = r + dr, cc = c + dc;
            if ((dr || dc) && rr >= 0 && rr < n && cc >= 0 && cc < n) {
              sum += prev[rr * n + cc];
              cnt++;
            }
          }
        }
        const p = sum / cnt;
        if (rng() < 0.7) cells[r * n + c] = p > 0.5 ? 1 : p < 0.45 ? 0 : prev[r * n + c];
      }
    }
  }
  if (sym !== 'none') {
    for (let r = 0; r < n; r++) for (let c = Math.ceil(n / 2); c < n; c++) cells[r * n + c] = cells[r * n + (n - 1 - c)];
    if (sym === 'both') for (let r = Math.ceil(n / 2); r < n; r++) for (let c = 0; c < n; c++) cells[r * n + c] = cells[(n - 1 - r) * n + c];
  }
  return cells;
}

/** 線ごとの数字が読みやすい範囲か：空の線がなく、数字の個数も多すぎない */
function tidy(clues: Clues, roast: Roast): boolean {
  for (const c of clues.rows) if (c.length === 0 || c.length > MAX_ROW_RUNS[roast]) return false;
  for (const c of clues.cols) if (c.length === 0 || c.length > MAX_RUNS[roast]) return false;
  return true;
}

export function generate(roast: Roast, seed: number): Nonogram {
  const n = SIZE[roast];
  const rng = mulberry32(seed * 7919 + 17);
  for (let attempt = 0; attempt < 400; attempt++) {
    const solution = pattern(n, roast, rng);
    const clues = cluesOf(n, solution);
    if (!tidy(clues, roast)) continue;
    const cand = { n, clues, solution };
    if (solve(n, clues).solved) return cand;
  }
  // 見つからないときの保険：全部塗った盤は必ず解ける形にならないので、十字の形を返す
  const solution = new Array<number>(n * n).fill(0);
  for (let i = 0; i < n; i++) {
    solution[i * n + Math.floor(n / 2)] = 1;
    solution[Math.floor(n / 2) * n + i] = 1;
  }
  return { n, clues: cluesOf(n, solution), solution };
}

// ---------- ヒントで確定したマス ----------

/** 確定したマスを答えの値にそろえた印の配列を返す */
export function keepFixed(marks: readonly number[], fixed: readonly number[], solution: readonly number[]): number[] {
  const out = marks.slice();
  for (const c of fixed) out[c] = solution[c];
  return out;
}

/** 保存された fixed が正しいか：範囲内・重複なし・盤面の値が答えと同じ */
export function validFixed(fixed: unknown, marks: readonly number[], solution: readonly number[]): fixed is number[] {
  if (!Array.isArray(fixed)) return false;
  const seen = new Set<number>();
  for (const c of fixed) {
    if (!Number.isInteger(c) || c < 0 || c >= marks.length || seen.has(c) || marks[c] !== solution[c]) return false;
    seen.add(c);
  }
  return true;
}
