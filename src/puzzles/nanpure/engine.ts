// ナンプレ（数独）エンジン。盤面は size*size の flat 配列（行優先）、0 = 空、値は 1..size。
// 候補はビットマスク（bit v = 値 v が候補）で扱う。
import { hashString, mulberry32, shuffle } from '../../lib/random';
import type { Roast } from '../types';

export type Size = 6 | 9;
export type Level = 'singles' | 'advanced';
export interface Nanpure {
  size: Size;
  givens: number[];
  solution: number[];
}
export interface Step {
  cell: number;
  value: number;
  reason: 'naked' | 'hidden-row' | 'hidden-col' | 'hidden-box' | 'advanced';
}

export function boxDims(size: Size): { rows: number; cols: number } {
  return size === 6 ? { rows: 2, cols: 3 } : { rows: 3, cols: 3 };
}

export function sizeForRoast(roast: Roast): Size {
  return roast === 'light' ? 6 : 9;
}

// ---------- 構造キャッシュ ----------
interface Layout {
  size: Size;
  n: number;
  full: number; // 全候補マスク（bit1..bit size）
  rows: number[][];
  cols: number[][];
  boxes: number[][];
  all: number[][]; // rows, cols, boxes の順
  boxOf: number[];
  peers: number[][];
}
const layouts = new Map<Size, Layout>();

function layout(size: Size): Layout {
  const cached = layouts.get(size);
  if (cached) return cached;
  const { rows: br, cols: bc } = boxDims(size);
  const n = size * size;
  const rows: number[][] = [];
  const cols: number[][] = [];
  const boxes: number[][] = [];
  for (let i = 0; i < size; i++) {
    rows.push([]);
    cols.push([]);
    boxes.push([]);
  }
  const boxOf: number[] = [];
  for (let c = 0; c < n; c++) {
    const r = Math.floor(c / size);
    const k = c % size;
    const b = Math.floor(r / br) * (size / bc) + Math.floor(k / bc);
    rows[r].push(c);
    cols[k].push(c);
    boxes[b].push(c);
    boxOf.push(b);
  }
  const peers: number[][] = [];
  for (let c = 0; c < n; c++) {
    const r = Math.floor(c / size);
    const k = c % size;
    const set = new Set<number>([...rows[r], ...cols[k], ...boxes[boxOf[c]]]);
    set.delete(c);
    peers.push([...set]);
  }
  const l: Layout = {
    size,
    n,
    full: ((1 << size) - 1) << 1,
    rows,
    cols,
    boxes,
    all: [...rows, ...cols, ...boxes],
    boxOf,
    peers,
  };
  layouts.set(size, l);
  return l;
}

function popcount(m: number): number {
  let c = 0;
  while (m) {
    m &= m - 1;
    c++;
  }
  return c;
}
/** 単一ビットのマスクから値を得る */
function bitValue(m: number): number {
  return 31 - Math.clz32(m);
}

// ---------- 検証・解数カウント ----------
export function isValidSolution(grid: number[], size: Size): boolean {
  const L = layout(size);
  if (grid.length !== L.n) return false;
  for (const u of L.all) {
    let seen = 0;
    for (const c of u) {
      const v = grid[c];
      if (!Number.isInteger(v) || v < 1 || v > size) return false;
      seen |= 1 << v;
    }
    if (seen !== L.full) return false;
  }
  return true;
}

/** 解の数を limit まで数える（MRV + ビットマスクのバックトラック） */
export function countSolutions(grid: number[], size: Size, limit = 2): number {
  const L = layout(size);
  const g = grid.slice();
  const rowUsed = new Array<number>(size).fill(0);
  const colUsed = new Array<number>(size).fill(0);
  const boxUsed = new Array<number>(size).fill(0);
  const colOf = (c: number) => c % size;
  const rowOf = (c: number) => Math.floor(c / size);
  for (let c = 0; c < L.n; c++) {
    const v = g[c];
    if (v === 0) continue;
    const bit = 1 << v;
    const r = rowOf(c);
    const k = colOf(c);
    const b = L.boxOf[c];
    if ((rowUsed[r] | colUsed[k] | boxUsed[b]) & bit) return 0; // 初期矛盾
    rowUsed[r] |= bit;
    colUsed[k] |= bit;
    boxUsed[b] |= bit;
  }
  let count = 0;
  const rec = (): void => {
    // 候補が最小の空きセルを選ぶ
    let best = -1;
    let bestMask = 0;
    let bestCnt = 99;
    for (let c = 0; c < L.n; c++) {
      if (g[c] !== 0) continue;
      const m = L.full & ~(rowUsed[rowOf(c)] | colUsed[colOf(c)] | boxUsed[L.boxOf[c]]);
      const pc = popcount(m);
      if (pc < bestCnt) {
        bestCnt = pc;
        best = c;
        bestMask = m;
        if (pc <= 1) break;
      }
    }
    if (best < 0) {
      count++;
      return;
    }
    if (bestCnt === 0) return;
    const r = rowOf(best);
    const k = colOf(best);
    const b = L.boxOf[best];
    let m = bestMask;
    while (m && count < limit) {
      const bit = m & -m;
      m ^= bit;
      g[best] = bitValue(bit);
      rowUsed[r] |= bit;
      colUsed[k] |= bit;
      boxUsed[b] |= bit;
      rec();
      rowUsed[r] &= ~bit;
      colUsed[k] &= ~bit;
      boxUsed[b] &= ~bit;
      g[best] = 0;
    }
  };
  rec();
  return count;
}

// ---------- 論理ソルバ ----------
interface State {
  L: Layout;
  grid: number[];
  cand: number[]; // 空きセルの候補マスク。埋まったセルは 0
  broken: boolean; // 矛盾（候補なしの空きセル）を検出
}

function makeState(grid: number[], size: Size): State {
  const L = layout(size);
  const st: State = { L, grid: grid.slice(), cand: new Array<number>(L.n).fill(0), broken: false };
  for (let c = 0; c < L.n; c++) {
    if (grid[c] !== 0) continue;
    let m = L.full;
    for (const p of L.peers[c]) if (grid[p] !== 0) m &= ~(1 << grid[p]);
    st.cand[c] = m;
    if (m === 0) st.broken = true;
  }
  return st;
}

function place(st: State, cell: number, v: number): void {
  st.grid[cell] = v;
  st.cand[cell] = 0;
  const bit = 1 << v;
  for (const p of st.L.peers[cell]) {
    if (st.grid[p] === 0) {
      st.cand[p] &= ~bit;
      if (st.cand[p] === 0) st.broken = true;
    }
  }
}

function findNaked(st: State): Step | null {
  for (let c = 0; c < st.L.n; c++) {
    const m = st.cand[c];
    if (m !== 0 && (m & (m - 1)) === 0) return { cell: c, value: bitValue(m), reason: 'naked' };
  }
  return null;
}

function findHidden(st: State): Step | null {
  const { L } = st;
  const kinds: Step['reason'][] = ['hidden-row', 'hidden-col', 'hidden-box'];
  for (let ui = 0; ui < L.all.length; ui++) {
    const reason = kinds[Math.floor(ui / L.size)];
    const u = L.all[ui];
    for (let v = 1; v <= L.size; v++) {
      const bit = 1 << v;
      let found = -1;
      let cnt = 0;
      for (const c of u) {
        if (st.cand[c] & bit) {
          cnt++;
          found = c;
          if (cnt > 1) break;
        }
      }
      if (cnt === 1) return { cell: found, value: v, reason };
    }
  }
  return null;
}

/** 候補の消去（ロックされた候補・ネイキッドペア）を1回分試す。変化があれば true */
function eliminate(st: State): boolean {
  const { L } = st;
  const rowOf = (c: number) => Math.floor(c / L.size);
  const colOf = (c: number) => c % L.size;
  // ポインティング：ボックス内で値 v の候補が1行/1列に収まる → その行/列の他セルから除外
  for (const box of L.boxes) {
    for (let v = 1; v <= L.size; v++) {
      const bit = 1 << v;
      const cells = box.filter((c) => st.cand[c] & bit);
      if (cells.length < 2) continue;
      const sameRow = cells.every((c) => rowOf(c) === rowOf(cells[0]));
      const sameCol = cells.every((c) => colOf(c) === colOf(cells[0]));
      const line = sameRow ? L.rows[rowOf(cells[0])] : sameCol ? L.cols[colOf(cells[0])] : null;
      if (!line) continue;
      let changed = false;
      for (const c of line) {
        if (L.boxOf[c] !== L.boxOf[cells[0]] && st.cand[c] & bit) {
          st.cand[c] &= ~bit;
          changed = true;
          if (st.cand[c] === 0) st.broken = true;
        }
      }
      if (changed) return true;
    }
  }
  // クレイミング：行/列内で値 v の候補が1ボックスに収まる → そのボックスの他セルから除外
  for (const line of [...L.rows, ...L.cols]) {
    for (let v = 1; v <= L.size; v++) {
      const bit = 1 << v;
      const cells = line.filter((c) => st.cand[c] & bit);
      if (cells.length < 2) continue;
      const b = L.boxOf[cells[0]];
      if (!cells.every((c) => L.boxOf[c] === b)) continue;
      let changed = false;
      for (const c of L.boxes[b]) {
        if (!line.includes(c) && st.cand[c] & bit) {
          st.cand[c] &= ~bit;
          changed = true;
          if (st.cand[c] === 0) st.broken = true;
        }
      }
      if (changed) return true;
    }
  }
  // ネイキッドペア（行/列/ボックス）
  for (const u of L.all) {
    for (let i = 0; i < u.length; i++) {
      const m = st.cand[u[i]];
      if (m === 0 || popcount(m) !== 2) continue;
      for (let j = i + 1; j < u.length; j++) {
        if (st.cand[u[j]] !== m) continue;
        let changed = false;
        for (const c of u) {
          if (c !== u[i] && c !== u[j] && st.cand[c] & m) {
            st.cand[c] &= ~m;
            changed = true;
            if (st.cand[c] === 0) st.broken = true;
          }
        }
        if (changed) return true;
      }
    }
  }
  return false;
}

export function logicalSolve(
  grid: number[],
  size: Size,
  level: Level,
): { solved: boolean; grid: number[] } {
  const st = makeState(grid, size);
  while (!st.broken) {
    const step = findNaked(st) ?? findHidden(st);
    if (step) {
      place(st, step.cell, step.value);
      continue;
    }
    if (level === 'advanced' && eliminate(st)) continue;
    break;
  }
  const solved = !st.broken && st.grid.every((v) => v !== 0);
  return { solved, grid: st.grid };
}

// ---------- 次の一手（ヒント） ----------
export function nextStep(grid: number[], size: Size): Step | null {
  const st = makeState(grid, size);
  if (st.broken || st.grid.every((v) => v !== 0)) return null;
  const plain = findNaked(st) ?? findHidden(st);
  if (plain) return plain;
  // 通常の候補では見つからない → 消去を重ねながら単一を探す
  while (eliminate(st) && !st.broken) {
    const s = findNaked(st) ?? findHidden(st);
    if (s) return { cell: s.cell, value: s.value, reason: 'advanced' };
  }
  return null;
}

// ---------- 生成 ----------
/** シャッフルしたバックトラックで完成盤面を作る */
function fillSolution(size: Size, rng: () => number): number[] {
  const L = layout(size);
  const g = new Array<number>(L.n).fill(0);
  const rowUsed = new Array<number>(size).fill(0);
  const colUsed = new Array<number>(size).fill(0);
  const boxUsed = new Array<number>(size).fill(0);
  const values = Array.from({ length: size }, (_, i) => i + 1);
  const rec = (c: number): boolean => {
    if (c === L.n) return true;
    const r = Math.floor(c / size);
    const k = c % size;
    const b = L.boxOf[c];
    for (const v of shuffle(values, rng)) {
      const bit = 1 << v;
      if ((rowUsed[r] | colUsed[k] | boxUsed[b]) & bit) continue;
      g[c] = v;
      rowUsed[r] |= bit;
      colUsed[k] |= bit;
      boxUsed[b] |= bit;
      if (rec(c + 1)) return true;
      rowUsed[r] &= ~bit;
      colUsed[k] &= ~bit;
      boxUsed[b] &= ~bit;
      g[c] = 0;
    }
    return false;
  };
  rec(0);
  return g;
}

const FLOORS: Record<Roast, number> = { light: 12, medium: 28, dark: 24 };

function attempt(roast: Roast, seed: number): { puzzle: Nanpure; ok: boolean } {
  const size = sizeForRoast(roast);
  const L = layout(size);
  const rng = mulberry32(seed);
  const solution = fillSolution(size, rng);
  const level: Level = roast === 'dark' ? 'advanced' : 'singles';
  const floor = FLOORS[roast];
  const givens = solution.slice();
  let count = L.n;
  for (const i of shuffle(Array.from({ length: L.n }, (_, k) => k), rng)) {
    if (givens[i] === 0) continue;
    const j = L.n - 1 - i; // 180度回転対称の相方
    const cells = i === j ? [i] : givens[j] === 0 ? [i] : [i, j];
    if (count - cells.length < floor) continue;
    const saved = cells.map((c) => givens[c]);
    for (const c of cells) givens[c] = 0;
    // 論理的に解ける = 推論が健全なので解は一意
    if (logicalSolve(givens, size, level).solved) {
      count -= cells.length;
    } else {
      cells.forEach((c, idx) => (givens[c] = saved[idx]));
    }
  }
  const puzzle: Nanpure = { size, givens, solution };
  // dark は singles だけでは解けないことが条件
  const ok = roast !== 'dark' || !logicalSolve(givens, size, 'singles').solved;
  return { puzzle, ok };
}

export function generate(roast: Roast, seed: number): Nanpure {
  const MAX_ATTEMPTS = 60;
  let best: Nanpure | null = null;
  for (let a = 0; a < MAX_ATTEMPTS; a++) {
    const s = a === 0 ? seed : hashString(`${seed}:${a}`);
    const { puzzle, ok } = attempt(roast, s);
    if (ok) return puzzle;
    // 最終手段用：与えられた数字が最も少ないものを残す
    const cnt = (p: Nanpure) => p.givens.filter((v) => v !== 0).length;
    if (!best || cnt(puzzle) < cnt(best)) best = puzzle;
  }
  return best as Nanpure;
}

// ---------- ヒントで確定したマス ----------

/** 確定したマスを答えの数字にそろえた配列を返す */
export function keepFixed(values: readonly number[], fixed: readonly number[], solution: readonly number[]): number[] {
  const out = values.slice();
  for (const i of fixed) out[i] = solution[i];
  return out;
}

/** 保存された fixed が正しいか：範囲内・重複なし・問題の数字ではない・盤面の値が答えと同じ */
export function validFixed(fixed: unknown, values: readonly number[], solution: readonly number[], givens: readonly number[]): fixed is number[] {
  if (!Array.isArray(fixed)) return false;
  const seen = new Set<number>();
  for (const i of fixed) {
    if (!Number.isInteger(i) || i < 0 || i >= values.length || seen.has(i) || givens[i] || values[i] !== solution[i]) return false;
    seen.add(i);
  }
  return true;
}

/**
 * 空いているマスのメモに、行・列・ブロックの数字を除いた候補を機械的に書き出す。
 * メモが空のマスには全候補を入れ、すでにメモがあるマスはプレイヤーの絞り込みを残したまま、
 * 入りえない数字だけを取り除く。変わるところがなければ null。
 */
export function fillNotes(grid: readonly number[], notes: readonly number[], size: Size): number[] | null {
  const l = layout(size);
  const out = notes.slice();
  let changed = false;
  for (let c = 0; c < l.n; c++) {
    if (grid[c]) {
      if (out[c]) {
        out[c] = 0;
        changed = true;
      }
      continue;
    }
    let cand = l.full;
    for (const p of l.peers[c]) if (grid[p]) cand &= ~(1 << grid[p]);
    const next = out[c] & cand || cand;
    if (next !== out[c]) {
      out[c] = next;
      changed = true;
    }
  }
  return changed ? out : null;
}
