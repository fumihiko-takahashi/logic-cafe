// クロスサム（カックロ形式）のエンジン。
// 盤面は size × size（0 行目・0 列目は手がかり用）。solution[i] = 0 は黒マス、1..9 は白マスの答え。
// across[i] / down[i] は、黒マス i に書かれた「右へ続く白マスの合計」「下へ続く白マスの合計」（無ければ 0）。
//
// 解き方（人が使う推論）：
//   1 段目 'combo'：ひと続きの合計と長さから、使える数字の組み合わせを列挙し、
//                    どのマスの候補にも入らない組は捨て、残った組に出てくる数字だけを各マスの候補にする。
//   2 段目 'exact'：組み合わせを実際にマスへ割り当てられるか（同じ数字を 2 回使わずに）まで確かめる。
//   3 段目 'trial'：ある数字を仮に入れて 2 段目の推論を進め、矛盾したらその数字は候補から外す。
import { hashString, mulberry32, shuffle } from '../../lib/random';
import type { Roast } from '../types';

export interface Sum {
  size: number;
  solution: number[];
  across: number[];
  down: number[];
}

export interface Run {
  dir: 'h' | 'v';
  /** 手がかりのある黒マス */
  clue: number;
  cells: number[];
  sum: number;
}

export type Level = 'combo' | 'exact' | 'trial';

export interface Step {
  cell: number;
  value: number;
  reason: Level;
  /** reason が combo / exact のとき、手がかりにしたひと続き */
  run?: Run;
}

export function sizeForRoast(roast: Roast): number {
  return roast === 'light' ? 6 : roast === 'medium' ? 8 : 9;
}

// ---------- 数字の組み合わせ表 ----------
const FULL = 0x3fe; // bit1..bit9
const POP: number[] = [];
for (let m = 0; m < 1024; m++) POP[m] = (m & 1) + (m > 1 ? POP[m >> 1] : 0);
/** COMBOS[len][sum] = その長さ・合計になる数字の組（ビットマスク）の一覧 */
export const COMBOS: number[][][] = Array.from({ length: 10 }, () => Array.from({ length: 46 }, () => [] as number[]));
for (let m = 1; m < 512; m++) {
  let s = 0;
  for (let d = 1; d <= 9; d++) if (m & (1 << (d - 1))) s += d;
  COMBOS[POP[m]][s].push(m << 1);
}

export function comboDigits(mask: number): number[] {
  const r: number[] = [];
  for (let d = 1; d <= 9; d++) if (mask & (1 << d)) r.push(d);
  return r;
}

// ---------- ひと続き（ラン）の取り出し ----------
export function runsOf(p: Sum): Run[] {
  const { size, solution } = p;
  const runs: Run[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const i = r * size + c;
      if (solution[i]) continue;
      if (p.across[i] > 0) {
        const cells: number[] = [];
        for (let k = c + 1; k < size && solution[r * size + k]; k++) cells.push(r * size + k);
        runs.push({ dir: 'h', clue: i, cells, sum: p.across[i] });
      }
      if (p.down[i] > 0) {
        const cells: number[] = [];
        for (let k = r + 1; k < size && solution[k * size + c]; k++) cells.push(k * size + c);
        runs.push({ dir: 'v', clue: i, cells, sum: p.down[i] });
      }
    }
  }
  return runs;
}

/** 盤面の答え以外（黒マスの位置・手がかり）が正しく、答えが全部のひと続きの合計・重複なしを満たすか */
export function isValidSolution(p: Sum): boolean {
  for (const run of runsOf(p)) {
    let s = 0, seen = 0;
    for (const i of run.cells) {
      const v = p.solution[i];
      if (v < 1 || v > 9 || seen & (1 << v)) return false;
      seen |= 1 << v;
      s += v;
    }
    if (s !== run.sum) return false;
  }
  return true;
}

// ---------- 推論・探索 ----------
interface Ctx {
  size: number;
  runs: Run[];
  white: number[];
  runsOfCell: number[][];
}

function ctxOf(p: Sum): Ctx {
  const runs = runsOf(p);
  const runsOfCell: number[][] = p.solution.map(() => []);
  runs.forEach((r, k) => r.cells.forEach((i) => runsOfCell[i].push(k)));
  const white = p.solution.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
  return { size: p.size, runs, white, runsOfCell };
}

const ctxCache = new WeakMap<Sum, Ctx>();
const getCtx = (p: Sum) => {
  let c = ctxCache.get(p);
  if (!c) ctxCache.set(p, (c = ctxOf(p)));
  return c;
};

/** 1 つのひと続きで候補をしぼる。変化があれば 1、矛盾なら -1、変化なしなら 0 */
function filterRun(run: Run, cand: Uint16Array, exact: boolean): number {
  const cells = run.cells;
  const k = cells.length;
  let changed = 0;
  // 確定した数字は他のマスから外す
  let again = true;
  while (again) {
    again = false;
    for (let a = 0; a < k; a++) {
      const m = cand[cells[a]];
      if (m === 0) return -1;
      if ((m & (m - 1)) === 0) {
        for (let b = 0; b < k; b++) {
          if (b !== a && cand[cells[b]] & m) {
            cand[cells[b]] &= ~m;
            if (cand[cells[b]] === 0) return -1;
            changed = 1;
            again = true;
          }
        }
      }
    }
  }
  let union = 0;
  for (let a = 0; a < k; a++) union |= cand[cells[a]];
  const list = COMBOS[k][run.sum];
  if (!exact) {
    let allowed = 0;
    for (const c of list) if ((c & ~union) === 0) allowed |= c;
    if (!allowed) return -1;
    for (let a = 0; a < k; a++) {
      const n = cand[cells[a]] & allowed;
      if (n === 0) return -1;
      if (n !== cand[cells[a]]) { cand[cells[a]] = n; changed = 1; }
    }
    return changed;
  }
  // exact：組をマスへ実際に割り当てられるかまで確かめる
  const possible = new Array<number>(k).fill(0);
  const assign = new Array<number>(k).fill(0);
  for (const c of list) {
    if (c & ~union) continue;
    const dfs = (a: number, used: number): void => {
      if (a === k) {
        for (let b = 0; b < k; b++) possible[b] |= 1 << assign[b];
        return;
      }
      let avail = cand[cells[a]] & c & ~used;
      while (avail) {
        const bit = avail & -avail;
        avail ^= bit;
        assign[a] = 31 - Math.clz32(bit);
        dfs(a + 1, used | bit);
      }
    };
    dfs(0, 0);
  }
  for (let a = 0; a < k; a++) {
    const n = cand[cells[a]] & possible[a];
    if (n === 0) return -1;
    if (n !== cand[cells[a]]) { cand[cells[a]] = n; changed = 1; }
  }
  return changed;
}

/** 最後まで推論を進める。矛盾したら false。onSingle は候補が 1 つに絞られた瞬間に呼ばれる */
function propagate(cx: Ctx, cand: Uint16Array, exact: boolean, onSingle?: (cell: number, run: number) => void): boolean {
  let any = true;
  while (any) {
    any = false;
    for (let r = 0; r < cx.runs.length; r++) {
      const run = cx.runs[r];
      const before = onSingle ? run.cells.map((i) => cand[i]) : null;
      const res = filterRun(run, cand, exact);
      if (res < 0) return false;
      if (res > 0) {
        any = true;
        if (onSingle && before) {
          run.cells.forEach((i, a) => {
            const m = cand[i];
            if (m !== before[a] && (m & (m - 1)) === 0) onSingle(i, r);
          });
        }
      }
    }
  }
  return true;
}

const solved = (cx: Ctx, cand: Uint16Array) => cx.white.every((i) => (cand[i] & (cand[i] - 1)) === 0);

function freshCand(p: Sum, values?: ArrayLike<number>): Uint16Array {
  const cand = new Uint16Array(p.size * p.size);
  p.solution.forEach((v, i) => {
    if (v) cand[i] = values && values[i] ? 1 << values[i] : FULL;
  });
  return cand;
}

/** 解の数を数える（limit に達したら打ち切る） */
export function countSolutions(p: Sum, limit = 2): number {
  const cx = getCtx(p);
  let count = 0;
  const rec = (cand: Uint16Array): void => {
    if (count >= limit) return;
    if (!propagate(cx, cand, false)) return;
    let best = -1, bc = 99;
    for (const i of cx.white) {
      const n = POP[cand[i]];
      if (n > 1 && n < bc) { bc = n; best = i; }
    }
    if (best < 0) { count++; return; }
    let m = cand[best];
    while (m && count < limit) {
      const bit = m & -m;
      m ^= bit;
      const next = cand.slice();
      next[best] = bit;
      rec(next);
    }
  };
  rec(freshCand(p));
  return count;
}

/** 推論だけで解けるか。level が深いほど強い推論を使う */
export function solvableAt(p: Sum, level: Level, values?: ArrayLike<number>): boolean {
  const cx = getCtx(p);
  const cand = freshCand(p, values);
  if (!propagate(cx, cand, level !== 'combo')) return false;
  if (level !== 'trial') return solved(cx, cand);
  for (;;) {
    if (solved(cx, cand)) return true;
    if (!trialRound(cx, cand)) return solved(cx, cand);
  }
}

/** 仮置きを 1 周する。候補が減ったら true */
function trialRound(cx: Ctx, cand: Uint16Array, found?: { cell: number; value: number }): boolean {
  let progressed = false;
  for (const i of cx.white) {
    if (POP[cand[i]] < 2) continue;
    let m = cand[i];
    while (m) {
      const bit = m & -m;
      m ^= bit;
      const t = cand.slice();
      t[i] = bit;
      if (!propagate(cx, t, true)) {
        cand[i] &= ~bit;
        progressed = true;
        if (cand[i] === 0) return false;
        if (!propagate(cx, cand, true)) return false;
        if (found && POP[cand[i]] === 1) { found.cell = i; found.value = 31 - Math.clz32(cand[i]); return true; }
      }
    }
  }
  return progressed;
}

/** 今の盤面（values：入っている数字、0 = 空）から、次に決められるマスを 1 つ見つける */
export function nextStep(p: Sum, values: ArrayLike<number>): Step | null {
  const cx = getCtx(p);
  const empty = (i: number) => p.solution[i] > 0 && !values[i];
  for (const level of ['combo', 'exact'] as const) {
    const cand = freshCand(p, values);
    let hit: { cell: number; run: number } | null = null;
    // 最初から 1 つに絞れているマス（候補が 1 つ）は、その時点では onSingle が呼ばれないので別に見る
    propagate(cx, cand, level === 'exact', (cell, run) => { if (!hit && empty(cell)) hit = { cell, run }; });
    if (hit) {
      const h: { cell: number; run: number } = hit;
      return { cell: h.cell, value: p.solution[h.cell], reason: level, run: cx.runs[h.run] };
    }
  }
  const cand = freshCand(p, values);
  if (propagate(cx, cand, true)) {
    const found = { cell: -1, value: 0 };
    for (let g = 0; g < 50; g++) {
      const hitNow = trialRound(cx, cand, found);
      if (found.cell >= 0 && empty(found.cell)) return { cell: found.cell, value: p.solution[found.cell], reason: 'trial' };
      if (!hitNow) break;
    }
  }
  const cell = p.solution.findIndex((v, i) => v > 0 && empty(i));
  return cell < 0 ? null : { cell, value: p.solution[cell], reason: 'trial' };
}

// ---------- 盤面の生成 ----------
export function makeLayout(n: number, rng: () => number, density: number): boolean[] | null {
  // white[i]：白マスか。0 行目・0 列目は常に黒
  const white = new Array<boolean>(n * n).fill(false);
  for (let r = 1; r < n; r++) for (let c = 1; c < n; c++) white[r * n + c] = true;
  const mirror = (i: number) => (n - Math.floor(i / n)) * n + (n - (i % n));
  const blacken = (i: number) => {
    white[i] = false;
    if (rng() < 0.85) white[mirror(i)] = false;
  };
  const target = Math.round((n - 1) * (n - 1) * density);
  let guard = 0;
  while (white.filter((w, i) => !w && i % n > 0 && i >= n).length < target && guard++ < 200) {
    blacken(n * (1 + Math.floor(rng() * (n - 1))) + 1 + Math.floor(rng() * (n - 1)));
  }
  for (let round = 0; round < 60; round++) {
    let dirty = false;
    // 長さ 1 や 7 以上のひと続きを直す
    for (const horizontal of [true, false]) {
      for (let a = 1; a < n; a++) {
        let b = 1;
        while (b < n) {
          const idx = (k: number) => (horizontal ? a * n + k : k * n + a);
          if (!white[idx(b)]) { b++; continue; }
          let e = b;
          while (e < n && white[idx(e)]) e++;
          const len = e - b;
          if (len === 1) { blacken(idx(b)); dirty = true; }
          else if (len > 6) {
            const cut = b + 2 + Math.floor(rng() * (len - 4));
            blacken(idx(cut));
            dirty = true;
          }
          b = e;
        }
      }
    }
    if (dirty) continue;
    // つながっていない白マスを黒くする（最大の連結成分だけ残す）
    const comp = new Array<number>(n * n).fill(-1);
    const sizes: number[] = [];
    for (let i = 0; i < n * n; i++) {
      if (!white[i] || comp[i] >= 0) continue;
      const id = sizes.length;
      let cnt = 0;
      const stack = [i];
      comp[i] = id;
      while (stack.length) {
        const x = stack.pop()!;
        cnt++;
        for (const y of [x - 1, x + 1, x - n, x + n]) if (y >= 0 && y < n * n && white[y] && comp[y] < 0 && Math.abs((y % n) - (x % n)) <= 1) { comp[y] = id; stack.push(y); }
      }
      sizes.push(cnt);
    }
    if (sizes.length > 1) {
      const big = sizes.indexOf(Math.max(...sizes));
      for (let i = 0; i < n * n; i++) if (white[i] && comp[i] !== big) white[i] = false;
      continue;
    }
    const whites = white.filter(Boolean).length;
    return whites >= (n - 1) * (n - 1) * 0.55 ? white : null;
  }
  return null;
}

export function fillDigits(white: boolean[], n: number, rng: () => number): number[] | null {
  const sol = new Array<number>(n * n).fill(0);
  const order = white.map((w, i) => (w ? i : -1)).filter((i) => i >= 0);
  let budget = 4000;
  const rec = (k: number): boolean => {
    if (k === order.length) return true;
    if (budget-- < 0) return false;
    const i = order[k];
    const used = new Set<number>();
    for (let j = i - 1; j >= 0 && j % n > 0 && sol[j]; j--) used.add(sol[j]);
    for (let j = i - n; j >= n && sol[j]; j -= n) used.add(sol[j]);
    for (const d of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rng)) {
      if (used.has(d)) continue;
      sol[i] = d;
      if (rec(k + 1)) return true;
    }
    sol[i] = 0;
    return false;
  };
  return rec(0) ? sol : null;
}

export function withClues(n: number, sol: number[]): Sum {
  const across = new Array<number>(n * n).fill(0);
  const down = new Array<number>(n * n).fill(0);
  for (let i = 0; i < n * n; i++) {
    if (sol[i]) continue;
    const r = Math.floor(i / n), c = i % n;
    let s = 0;
    for (let k = c + 1; k < n && sol[r * n + k]; k++) s += sol[r * n + k];
    across[i] = s;
    s = 0;
    for (let k = r + 1; k < n && sol[k * n + c]; k++) s += sol[k * n + c];
    down[i] = s;
  }
  return { size: n, solution: sol, across, down };
}

/** 求める難しさに合っているか。light：1 段目で解ける／medium：2 段目が必要／dark：3 段目（仮置き）が必要 */
function fits(p: Sum, roast: Roast, strict: boolean): boolean {
  const l1 = solvableAt(p, 'combo');
  if (roast === 'light') return l1;
  const l2 = l1 || solvableAt(p, 'exact');
  if (roast === 'medium') return strict ? !l1 && l2 : l2;
  if (l2) return false;
  return solvableAt(p, 'trial');
}

export const stats = { layout: 0, fill: 0, uniq: 0, fit: 0, n: 0 };
export function generate(roast: Roast, seed: number): Sum {
  const n = sizeForRoast(roast);
  const rng = mulberry32(hashString(`sum-${roast}-${seed >>> 0}`));
  let fallback: Sum | null = null;
  for (let attempt = 0; attempt < 4000; attempt++) {
    const strict = attempt < 400;
    const density = roast === 'light' ? 0.2 + rng() * 0.12 : 0.2 + rng() * 0.14;
    const white = makeLayout(n, rng, density);
    stats.n++;
    if (!white) { stats.layout++; continue; }
    const sol = fillDigits(white, n, rng);
    if (!sol) { stats.fill++; continue; }
    const p = withClues(n, sol);
    if (countSolutions(p, 2) !== 1) { stats.uniq++; continue; }
    stats.fit++;
    if (fits(p, roast, strict)) return p;
    if (!fallback) fallback = p;
  }
  if (fallback) return fallback;
  throw new Error('sum: generation failed');
}
